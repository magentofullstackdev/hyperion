<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Email;

use Magento\Email\Model\AbstractTemplate;
use Magento\Email\Model\Template\Filter;
use Magento\Framework\View\Design\ThemeInterface;
use Magentofullstackdev\HyperionCore\Model\Email\DocumentSemantics;
use Magentofullstackdev\HyperionCore\Plugin\Email\Model\AbstractTemplatePlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class DocumentSemanticsTest extends TestCase
{
    private const ROLE = ' role="presentation"';

    private function semantics(): DocumentSemantics
    {
        return new DocumentSemantics(
            ['wrapper' => 'wrapper', 'main' => 'main', 'message-info' => 'message-info'],
            ['email-intro' => 'email-intro']
        );
    }

    public function testRootWithoutLanguageGetsTheLanguageOfTheEmail(): void
    {
        $html = "<!DOCTYPE html>\n<html xmlns=\"http://www.w3.org/1999/xhtml\">\n<head></head><body>Ciao</body></html>";

        self::assertSame(
            "<!DOCTYPE html>\n<html lang=\"it\" xmlns=\"http://www.w3.org/1999/xhtml\">\n<head></head><body>Ciao</body></html>",
            $this->semantics()->apply($html, 'it')
        );
    }

    public function testRootThatAlreadyHasALanguageIsUntouched(): void
    {
        $html = '<html LANG="de"><body><p>Hallo</p></body></html>';

        self::assertSame($html, $this->semantics()->apply($html, 'it'));
    }

    public function testAttributesThatOnlyContainLangInTheirNameDoNotCount(): void
    {
        $html = '<html data-lang="de" xml:lang="de"><body></body></html>';

        self::assertSame(
            '<html lang="en" data-lang="de" xml:lang="de"><body></body></html>',
            $this->semantics()->apply($html, 'en')
        );
    }

    public function testFragmentWithoutRootGetsNoLanguage(): void
    {
        $html = '<p>Only a fragment</p>';

        self::assertSame($html, $this->semantics()->apply($html, 'it'));
    }

    public function testOnlyTheFirstRootGetsTheLanguage(): void
    {
        $html = '<html><body><pre>&lt;html&gt;</pre></body></html><html>';

        self::assertSame(
            '<html lang="fr"><body><pre>&lt;html&gt;</pre></body></html><html>',
            $this->semantics()->apply($html, 'fr')
        );
    }

    public function testEmptyLanguageAddsNoLanguage(): void
    {
        $html = '<html><body></body></html>';

        self::assertSame($html, $this->semantics()->apply($html, ''));
    }

    public function testLayoutTableGetsThePresentationRoleAndDataTableDoesNot(): void
    {
        $html = '<table class="wrapper" width="100%"><tr><td>'
            . '<table class="email-items"><thead><tr><th>Items</th></tr></thead></table>'
            . '<table class="wide message-info"><tr><td>Note</td></tr></table>'
            . '</td></tr></table>';

        self::assertSame(
            '<table role="presentation" class="wrapper" width="100%"><tr><td>'
            . '<table class="email-items"><thead><tr><th>Items</th></tr></thead></table>'
            . '<table role="presentation" class="wide message-info"><tr><td>Note</td></tr></table>'
            . '</td></tr></table>',
            $this->semantics()->apply($html, 'en')
        );
    }

    public function testTableThatAlreadyHasARoleIsUntouched(): void
    {
        $html = '<table ROLE="grid" class="wrapper"><tr><td></td></tr></table>';

        self::assertSame($html, $this->semantics()->apply($html, 'en'));
    }

    public function testClassMatchingIsWholeTokenAndCaseSensitive(): void
    {
        $html = '<table class="wrapper-inner"></table><table class="Main"></table><table class="main-content"></table>';

        self::assertSame($html, $this->semantics()->apply($html, 'en'));
    }

    public function testTableWithoutClassIsALayoutTableOnlyWhenItsFirstRowIsALayoutRow(): void
    {
        $html = "<table>\n    <tr class=\"email-intro\"><td>Hi</td></tr></table>"
            . "<table style='margin: 0'><tbody>\n<tr class=\"email-intro other\"><td>Hi</td></tr></tbody></table>"
            . '<table><tr><td>Grid cell</td></tr><tr class="email-intro"><td></td></tr></table>'
            . '<table class="email-items"><tr class="email-intro"><td></td></tr></table>';

        self::assertSame(
            "<table role=\"presentation\">\n    <tr class=\"email-intro\"><td>Hi</td></tr></table>"
            . "<table role=\"presentation\" style='margin: 0'><tbody>\n<tr class=\"email-intro other\"><td>Hi</td></tr></tbody></table>"
            . '<table><tr><td>Grid cell</td></tr><tr class="email-intro"><td></td></tr></table>'
            . '<table class="email-items"><tr class="email-intro"><td></td></tr></table>',
            $this->semantics()->apply($html, 'en')
        );
    }

    public function testMarkupInsideCommentsStylesAndScriptsIsUntouched(): void
    {
        $html = '<!-- <html> <table class="wrapper"> --><style type="text/css">td > a { color: red }'
            . ' /* <table class="main"> */</style><script type="text/plain"><table class="wrapper"></script>'
            . '<!--[if mso]><table class="main"><![endif]--><!-- unterminated <table class="wrapper">';

        self::assertSame($html, $this->semantics()->apply($html, 'en'));
    }

    public function testMarkupInsideTitleTextareaAndCdataIsUntouched(): void
    {
        $html = '<title>Order <table class="main"> placed</title>'
            . '<textarea name="note"><html><table class="wrapper"></textarea>'
            . '<![CDATA[ <table class="main"> ]]>'
            . '<TITLE>unterminated <table class="wrapper">';

        self::assertSame($html, $this->semantics()->apply($html, 'en'));
    }

    public function testMarkupInsideAnAttributeValueOfAnotherElementIsNeitherChangedNorSkipped(): void
    {
        $html = '<p title="<table class=\'main\'>">a</p><table class="main"></table>'
            . '<p title="<script>">b</p><table class="wrapper"></table>'
            . '<a title=\'<!--\' href="#">c</a><table class="main"></table>'
            . '<img alt="<style>" src="a.png"><table class="message-info"></table>'
            . '<span data-x="<title>">d</span><table class="wrapper"></table>';

        self::assertSame(
            '<p title="<table class=\'main\'>">a</p><table role="presentation" class="main"></table>'
            . '<p title="<script>">b</p><table role="presentation" class="wrapper"></table>'
            . '<a title=\'<!--\' href="#">c</a><table role="presentation" class="main"></table>'
            . '<img alt="<style>" src="a.png"><table role="presentation" class="message-info"></table>'
            . '<span data-x="<title>">d</span><table role="presentation" class="wrapper"></table>',
            $this->semantics()->apply($html, 'en')
        );
    }

    public function testAQuoteOutsideAnAttributeValueDoesNotHideTheTablesAfterIt(): void
    {
        $html = '<img alt=Jane\'s src=a.png><table class="main"></table><p>It\'s "here"</p>'
            . '<table class="wrapper"></table>';

        self::assertSame(
            '<img alt=Jane\'s src=a.png><table role="presentation" class="main"></table><p>It\'s "here"</p>'
            . '<table role="presentation" class="wrapper"></table>',
            $this->semantics()->apply($html, 'en')
        );
    }

    public function testApplyingTheSemanticsTwiceChangesNothingMore(): void
    {
        $html = $this->orderEmail() . '<p title="<table class=\'main\'>"></p><title><table class="main"></title>';
        $once = $this->semantics()->apply($html, 'it');

        self::assertSame($once, $this->semantics()->apply($once, 'it'));
    }

    public function testAnEmailThatCannotBeScannedRaisesInsteadOfReturningAPartialResult(): void
    {
        $limit = (string) ini_get('pcre.backtrack_limit');
        ini_set('pcre.backtrack_limit', '1');
        try {
            $this->expectException(\RuntimeException::class);
            $this->expectExceptionMessage('the email could not be scanned');
            $this->semantics()->apply($this->orderEmail(), 'it');
        } finally {
            ini_set('pcre.backtrack_limit', $limit);
        }
    }

    public function testAnEmailThatCannotBeScannedIsSentUnchangedAndTheFailureIsLoggedOnce(): void
    {
        $filter = $this->createStub(Filter::class);
        $filter->method('getDesignParams')->willReturn([
            'themeModel' => $this->hyperionTheme(),
            'locale' => 'it_IT',
        ]);
        $template = $this->createStub(AbstractTemplate::class);
        $template->method('isPlain')->willReturn(false);
        $template->method('isChildTemplate')->willReturn(false);
        $template->method('getTemplateFilter')->willReturn($filter);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('could not be scanned'));
        $plugin = new AbstractTemplatePlugin($this->semantics(), $logger, ['Magentofullstackdev/hyperion']);
        $email = $this->orderEmail();

        $limit = (string) ini_get('pcre.backtrack_limit');
        ini_set('pcre.backtrack_limit', '1');
        try {
            $result = $plugin->afterGetProcessedTemplate($template, $email);
        } finally {
            ini_set('pcre.backtrack_limit', $limit);
        }

        self::assertSame($email, $result);
    }

    public function testManyStartTagsLeftOpenUpToTheEndOfTheEmailAreScannedInLinearTime(): void
    {
        $html = '<html><body><table class="main"></table>' . str_repeat('<a', 131072);
        $expected = '<html lang="en"><body><table role="presentation" class="main"></table>' . str_repeat('<a', 131072);

        $start = hrtime(true);
        $result = $this->semantics()->apply($html, 'en');
        $seconds = (hrtime(true) - $start) / 1e9;

        self::assertSame($expected, $result);
        self::assertLessThan(1.0, $seconds, sprintf('%.3f s to scan %d bytes', $seconds, strlen($html)));
    }

    public function testQuotedGreaterThanSignDoesNotEndTheStartTag(): void
    {
        $html = '<table style=\'font-family: "Segoe UI"\' title="a > b" class="main"><tr><td></td></tr></table>';

        self::assertSame(
            '<table role="presentation" style=\'font-family: "Segoe UI"\' title="a > b" class="main"><tr><td></td></tr></table>',
            $this->semantics()->apply($html, 'en')
        );
    }

    public function testUppercaseTagNamesKeepTheirSpelling(): void
    {
        $html = '<HTML><BODY><TABLE CLASS="wrapper"></TABLE></BODY></HTML>';

        self::assertSame(
            '<HTML lang="en"><BODY><TABLE role="presentation" CLASS="wrapper"></TABLE></BODY></HTML>',
            $this->semantics()->apply($html, 'en')
        );
    }

    public function testEveryByteOutsideTheChangedStartTagsIsIdentical(): void
    {
        $html = $this->orderEmail();
        $result = $this->semantics()->apply($html, 'it');

        self::assertSame(1, substr_count($result, ' lang="it"'));
        self::assertSame(4, substr_count($result, self::ROLE));
        self::assertSame($html, str_replace([' lang="it"', self::ROLE], '', $result));
    }

    public function testShippedLayoutClassesMarkEveryLayoutTableOfAnOrderEmailAndNoDataTable(): void
    {
        $semantics = new DocumentSemantics(
            $this->shippedArgument('layoutTableClasses'),
            $this->shippedArgument('layoutRowClasses')
        );
        $result = $semantics->apply($this->orderEmail(), 'en');

        foreach (['wrapper', 'main', 'message-info', 'order-details', 'message-gift', 'button', 'inner-wrapper'] as $class) {
            self::assertStringContainsString('<table role="presentation" class="' . $class . '"', $result, $class);
        }
        self::assertStringContainsString("<table role=\"presentation\">\n<tr class=\"email-intro\">", $result);
        foreach (['email-items', 'shipment-track', 'message-details', 'data table'] as $class) {
            self::assertStringContainsString('<table class="' . $class . '"', $result, $class);
        }
        self::assertStringContainsString("<table>\n<tr>\n<td class=\"col photo\">", $result);
    }

    private function hyperionTheme(): ThemeInterface
    {
        $hyperion = $this->createStub(ThemeInterface::class);
        $hyperion->method('getThemePath')->willReturn('Magentofullstackdev/hyperion');
        $theme = $this->createStub(ThemeInterface::class);
        $theme->method('getInheritedThemes')->willReturn([$hyperion]);

        return $theme;
    }

    /**
     * Items of an array argument of the module's global di.xml for DocumentSemantics.
     *
     * @param string $name
     * @return string[]
     */
    private function shippedArgument(string $name): array
    {
        $xml = simplexml_load_file(dirname(__DIR__, 4) . '/etc/di.xml');
        self::assertNotFalse($xml);
        $items = $xml->xpath(
            '/config/type[@name="Magentofullstackdev\HyperionCore\Model\Email\DocumentSemantics"]'
            . '/arguments/argument[@name="' . $name . '"]/item'
        );
        self::assertNotEmpty($items, $name);

        return array_map(static fn (\SimpleXMLElement $item): string => (string) $item, $items);
    }

    /**
     * A processed order email: header and footer wrapper tables, the intro table, the order
     * details columns, the item and tracking data tables, a payment information table, a table
     * that already has a role (single quoted, so the inserted attributes can be counted).
     *
     * @return string
     */
    private function orderEmail(): string
    {
        return implode("\n", [
            '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">',
            '<html xmlns="http://www.w3.org/1999/xhtml">',
            '<head><style type="text/css">table.main { width: 100%; } .button td { padding: 0 }</style></head>',
            '<body style=\'font-family: "Segoe UI", sans-serif\'>',
            '<!-- Begin wrapper table -->',
            '<table class="wrapper" width="100%" style=\'font-family: "Segoe UI"\'>',
            '<tr><td class="wrapper-inner" align="center">',
            '<table class="main" align="center">',
            '<tr><td class="main-content">',
            '<table>',
            '<tr class="email-intro">',
            '<td><p class="greeting">Jane,</p></td>',
            '</tr>',
            '<tr class="email-information"><td>',
            '<table class="message-info"><tr><td>Leave it at the door &amp; ring.</td></tr></table>',
            '<table class="order-details"><tr><td class="address-details"><h3>Billing Info</h3></td></tr>',
            '<tr><td class="method-info"><dl class="payment-method"><dt>Card</dt><dd>',
            '<table class="data table"><tr><th scope="row">Last 4</th><td>1111</td></tr></table>',
            '</dd></dl></td></tr></table>',
            '<table class="shipment-track"><thead><tr><th>Shipped By</th><th>Tracking Number</th></tr></thead></table>',
            '<table class="email-items"><thead><tr><th class="item-info">Items</th><th class="item-qty">Qty</th></tr></thead>',
            '<tbody><tr><td>Bag<table class="message-gift"><tr><td><h3>Gift Message</h3></td></tr></table></td><td>1</td></tr></tbody>',
            '</table>',
            '<table class="button" width="100%" border="0" cellspacing="0" cellpadding="0"><tr><td>',
            '<table class="inner-wrapper" border="0" cellspacing="0" cellpadding="0" align="center"><tr><td>',
            '<a href="https://example.com/">Set a New Password</a></td></tr></table></td></tr></table>',
            '<table class="message-details"><tr><td><strong>Name</strong></td><td>Jane</td></tr></table>',
            '<table>',
            '<tr>',
            '<td class="col photo"><img src="https://example.com/a.jpg" alt="Bag"></td>',
            '</tr>',
            '</table>',
            '</td></tr></table>',
            '</td></tr></table>',
            '<table class="hyperion-delivery" role=\'presentation\'><tr><td>Delivery</td></tr></table>',
            '</td></tr></table>',
            '</td></tr></table>',
            '<!-- End wrapper table -->',
            '</body>',
            '</html>',
        ]);
    }
}
