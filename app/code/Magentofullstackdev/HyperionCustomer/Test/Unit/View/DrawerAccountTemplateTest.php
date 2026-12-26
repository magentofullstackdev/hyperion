<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCustomer\Test\Unit\View;

use Magento\Framework\Escaper;
use Magento\Framework\View\Element\Template;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use Magentofullstackdev\HyperionCore\ViewModel\Icon;
use Magentofullstackdev\HyperionCustomer\Block\Welcome\Fragment;
use Magentofullstackdev\HyperionCustomer\ViewModel\PersistentSession;
use PHPUnit\Framework\TestCase;

/**
 * The account boxes of the navigation drawer: the name above the quick links
 * and Sign Out below them for a signed-in customer, the greeting for a
 * remembered visitor, nothing for a guest. The boxes are empty in the cached
 * page and every header state answer sets them again, so an answer without
 * content empties them.
 */
class DrawerAccountTemplateTest extends TestCase
{
    private const MODULE = __DIR__ . '/../../..';
    private const TEMPLATES = self::MODULE . '/view/frontend/templates/welcome/';
    private const HANDLE = 'hyperion_customer_remembered';
    private const PLACEHOLDER = 'hyperion-remembered-mobile';
    private const SIGN_OUT_PLACEHOLDER = 'hyperion-sign-out-mobile';
    private const LOGOUT_URL = 'https://shop.test/customer/account/logout/';

    public function testASignedInCustomerGetsTheNameAboveALine(): void
    {
        $html = $this->drawer(true, 'Veronica <b>', 'greeting');

        self::assertStringContainsString('Signed in as', $html);
        self::assertStringContainsString('Veronica &lt;b&gt;', $html);
        self::assertMatchesRegularExpression(
            '#^<div class="[^"]*\bborder-b border-subtle\b[^"]*" data-hyperion-signed-in>#',
            trim($html)
        );
        self::assertStringNotContainsString('greeting', $html);
        self::assertStringNotContainsString('Sign Out', $html);
    }

    public function testNoBoxIsDrawnWhenTheNameCannotBeRead(): void
    {
        self::assertSame('', $this->drawer(true, '', ''));
    }

    public function testSignOutIsTheButtonOfTheAccountMenuUnderALine(): void
    {
        $html = $this->signOut(true);

        self::assertMatchesRegularExpression('#^<div class="[^"]*\bborder-t border-subtle\b[^"]*">#', trim($html));
        self::assertMatchesRegularExpression(
            '#<a href="' . preg_quote(self::LOGOUT_URL, '#') . '"[^>]*>\s*<svg data-icon="logout"></svg>\s*Sign Out\s*</a>#',
            $html
        );
        $menu = (string) file_get_contents(self::TEMPLATES . 'fragment.phtml');
        self::assertSame(
            [],
            array_diff($this->signOutClasses($menu), $this->signOutClasses(
                (string) file_get_contents(self::TEMPLATES . 'drawer-sign-out.phtml')
            )),
            'the button of the drawer has the style of the one in the account menu'
        );
    }

    public function testOnlyASignedInCustomerGetsSignOut(): void
    {
        self::assertSame('', $this->signOut(false));
    }

    public function testARememberedVisitorGetsTheGreetingAndNoSignOut(): void
    {
        $greeting = $this->remembered(true);

        self::assertStringContainsString('Welcome back, Veronica', $greeting);
        self::assertSame($greeting, $this->drawer(false, '', $greeting));
        self::assertStringNotContainsString('Sign Out', $greeting);
    }

    public function testAGuestGetsNoCharacterAtAll(): void
    {
        self::assertSame('', $this->remembered(false));
        self::assertSame('', $this->drawer(false, '', ''));
    }

    public function testEveryHeaderStateAnswerSetsTheBoxAgain(): void
    {
        $xml = simplexml_load_file(self::MODULE . '/etc/frontend/di.xml');
        self::assertNotFalse($xml);
        $targets = $xml->xpath(
            '//argument[@name="fragments"]/item[item[@name="handle"]="' . self::HANDLE . '"]/item[@name="target_id"]'
        );

        self::assertSame(
            [self::PLACEHOLDER, self::SIGN_OUT_PLACEHOLDER],
            array_map('strval', $targets ?: [])
        );
        self::assertStringNotContainsString(
            'hx-swap-oob',
            $this->drawer(true, 'Veronica', '') . $this->remembered(true) . $this->signOut(true),
            'the header state answer wraps the fragment itself'
        );
    }

    public function testEveryBlockOfTheFragmentIsUncacheable(): void
    {
        $xml = simplexml_load_file(self::MODULE . '/view/frontend/layout/' . self::HANDLE . '.xml');
        self::assertNotFalse($xml);
        $flags = array_map('strval', $xml->xpath('//block/@cacheable') ?: []);

        self::assertCount(count($xml->xpath('//block') ?: []), $flags);
        self::assertSame(['false'], array_values(array_unique($flags)));
    }

    public function testTheCachedHeaderHoldsTheBoxesEmptyAroundTheQuickLinks(): void
    {
        $file = dirname(__DIR__, 7)
            . '/app/design/frontend/Magentofullstackdev/hyperion/Magento_Theme/templates/html/header.phtml';
        if (!is_file($file)) {
            self::markTestSkipped('The Hyperion theme sources are not next to this module.');
        }

        $header = (string) file_get_contents($file);
        $name = strpos($header, '<div id="' . self::PLACEHOLDER . '" class="empty:hidden"></div>');
        $signOut = strpos($header, '<div id="' . self::SIGN_OUT_PLACEHOLDER . '" class="empty:hidden"></div>');
        $links = strpos($header, "__('My account')");
        $lastLink = strrpos($header, '$headerLinksHtml ?>');

        self::assertIsInt($name);
        self::assertIsInt($signOut);
        self::assertGreaterThan($name, $links, 'the name comes before the quick links');
        self::assertGreaterThan($lastLink, $signOut, 'Sign Out comes after the last link');
    }

    /**
     * The Sign Out box of the drawer.
     */
    private function signOut(bool $signedIn): string
    {
        $block = $this->createStub(Fragment::class);
        $block->method('isLoggedIn')->willReturn($signedIn);
        $block->method('getLogoutUrl')->willReturn(self::LOGOUT_URL);
        $icons = $this->createStub(Icon::class);
        $icons->method('render')->willReturnCallback(
            static fn (string $name): string => '<svg data-icon="' . $name . '"></svg>'
        );
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturnMap([[Icon::class, $icons]]);

        return $this->render('drawer-sign-out.phtml', $block, $viewModels);
    }

    /**
     * The classes of the Sign Out link in the source of a template.
     *
     * @return string[]
     */
    private function signOutClasses(string $template): array
    {
        self::assertSame(1, preg_match('#getLogoutUrl\(\)\) \?>"\s+class="([^"]+)"#', $template, $match));

        return preg_split('/\s+/', trim($match[1])) ?: [];
    }

    /**
     * The fragment of the drawer; `$greeting` is what its remembered visitor child renders.
     */
    private function drawer(bool $signedIn, string $name, string $greeting): string
    {
        $block = $this->createStub(Fragment::class);
        $block->method('isLoggedIn')->willReturn($signedIn);
        $block->method('getCustomerName')->willReturn($name);
        $block->method('getLogoutUrl')->willReturn(self::LOGOUT_URL);
        $block->method('getChildHtml')->willReturnCallback(
            static fn ($alias = ''): string => $alias === 'hyperion.customer.remembered.drawer' ? $greeting : ''
        );

        return $this->render('drawer.phtml', $block, $this->createStub(ViewModelRegistry::class));
    }

    /**
     * The greeting as the drawer's child block renders it.
     */
    private function remembered(bool $persistent): string
    {
        $session = $this->createStub(PersistentSession::class);
        $session->method('isPersistent')->willReturn($persistent);
        $session->method('getCustomerName')->willReturn('Veronica');
        $session->method('getNotYouUrl')->willReturn('https://shop.test/persistent/index/unsetCookie/');
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturnMap([[PersistentSession::class, $session]]);
        // The header state answer asks every fragment for its out of band form.
        $block = $this->createStub(Template::class);
        $block->method('getData')->willReturn(true);

        return $this->render('remembered.phtml', $block, $viewModels);
    }

    private function render(string $template, Template $block, ViewModelRegistry $viewModels): string
    {
        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtml')->willReturnCallback($escape);
        $escaper->method('escapeUrl')->willReturnCallback($escape);

        ob_start();
        try {
            (static function (string $file, $block, $escaper, $viewModels): void {
                include $file;
            })(self::TEMPLATES . $template, $block, $escaper, $viewModels);
        } finally {
            $html = (string) ob_get_clean();
        }

        return $html;
    }
}
