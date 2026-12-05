<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Test\Unit\Model\Content;

use Magentofullstackdev\HyperionCms\Model\Content\HtmlTokenizer;
use Magentofullstackdev\HyperionCms\Model\Content\TableScrollWrapper;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class TableScrollWrapperTest extends TestCase
{
    private const OPEN = '<div class="hyperion-table-scroll" role="region" tabindex="0" aria-label="';

    private function wrapper(): TableScrollWrapper
    {
        return new TableScrollWrapper(new HtmlTokenizer(), $this->createStub(LoggerInterface::class));
    }

    public function testATableWithoutCaptionIsNamedTableAndKeepsEveryByte(): void
    {
        $table = "<TABLE class='rates' style=\"width:100%\" data-x=a>\n<tr><td>Caf&eacute;&nbsp;&amp; tea</td>"
            . '<td><img src="/media/a.jpg" alt=""></td></tr></TABLE>';

        $this->assertSame(
            '<p>Before</p>' . self::OPEN . 'Table">' . $table . '</div><p>After</p>',
            $this->wrapper()->wrap('<p>Before</p>' . $table . '<p>After</p>')
        );
    }

    public function testATableIsNamedAfterTheTextOfItsCaption(): void
    {
        $table = "<table><caption> Shipping <b>rates</b> &amp;\n times &quot;EU&quot; </caption>"
            . '<tr><td>1</td></tr></table>';

        $this->assertSame(
            self::OPEN . 'Shipping rates &amp; times &quot;EU&quot;">' . $table . '</div>',
            $this->wrapper()->wrap($table)
        );
    }

    public function testAnEmptyCaptionFallsBackToTable(): void
    {
        $table = '<table><caption> <span></span> </caption><tr><td>1</td></tr></table>';

        $this->assertSame(self::OPEN . 'Table">' . $table . '</div>', $this->wrapper()->wrap($table));
    }

    public function testATableInsideAnotherTableIsNotWrappedAndItsCaptionDoesNotNameTheOuterOne(): void
    {
        $html = '<table><tr><td><table><caption>Inner</caption><tr><td>1</td></tr></table></td></tr></table>';

        $result = $this->wrapper()->wrap($html);

        $this->assertSame(self::OPEN . 'Table">' . $html . '</div>', $result);
        $this->assertSame(1, substr_count($result, 'hyperion-table-scroll'));
    }

    public function testATableAlreadyInAWrapperIsNotWrappedTwice(): void
    {
        $html = '<p>Rates</p><table><caption>One</caption><tr><td>1</td></tr></table>'
            . '<div class="hyperion-table-scroll extra" role="region" tabindex="0" aria-label="Two">' . "\n "
            . '<table><tr><td>2</td></tr></table></div>';

        $once = $this->wrapper()->wrap($html);

        $this->assertSame(2, substr_count($once, 'class="hyperion-table-scroll'));
        $this->assertSame($once, $this->wrapper()->wrap($once), 'a second pass changes nothing');
    }

    public function testEveryTableOfPageBuilderContentIsWrappedInPlace(): void
    {
        $first = '<table><thead><tr><th>Size</th></tr></thead><tbody><tr><td>S</td></tr></tbody></table>';
        $second = '<table border="1"><tr><td>M</td></tr></table>';
        $html = '<style>#html-body [data-pb-style=A1]{display:flex}</style>'
            . '<div data-content-type="row" data-appearance="contained" data-element="main">'
            . '<div data-element="inner" data-pb-style="A1">'
            . '<div data-content-type="html" data-appearance="default" data-element="main">' . $first . '</div>'
            . '<div data-content-type="text" data-appearance="default" data-element="main">'
            . '<p>Text</p>' . $second . '</div></div></div>';

        $this->assertSame(
            '<style>#html-body [data-pb-style=A1]{display:flex}</style>'
            . '<div data-content-type="row" data-appearance="contained" data-element="main">'
            . '<div data-element="inner" data-pb-style="A1">'
            . '<div data-content-type="html" data-appearance="default" data-element="main">'
            . self::OPEN . 'Table">' . $first . '</div></div>'
            . '<div data-content-type="text" data-appearance="default" data-element="main">'
            . '<p>Text</p>' . self::OPEN . 'Table">' . $second . '</div></div></div></div>',
            $this->wrapper()->wrap($html)
        );
    }

    /**
     * @return array<string, array{string}>
     */
    public static function layoutTables(): array
    {
        return [
            'presentation' => ['<table role="presentation"><tr><td>Layout</td></tr></table>'],
            'none, single quotes and upper case' => ["<TABLE ROLE='None' class=\"grid\"><tr><td>Layout</td></tr></TABLE>"],
            'first token of a list with a fallback' => ['<table role=" presentation table"><tr><td>Layout</td></tr></table>'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('layoutTables')]
    public function testATableMarkedAsLayoutIsNotWrapped(string $table): void
    {
        $html = '<p>Before</p>' . $table . '<p>After</p>';

        $this->assertSame($html, $this->wrapper()->wrap($html));
    }

    public function testADataTableInsideALayoutTableIsWrapped(): void
    {
        $inner = '<table><caption>Sizes</caption><tr><td>S</td></tr></table>';
        $html = '<table role="presentation"><tr><td>' . $inner . '</td></tr></table>';

        $this->assertSame(
            '<table role="presentation"><tr><td>' . self::OPEN . 'Sizes">' . $inner . '</div></td></tr></table>',
            $this->wrapper()->wrap($html)
        );
    }

    public function testATableWithAnotherRoleIsWrapped(): void
    {
        $table = '<table role="grid"><tr><td>1</td></tr></table>';

        $this->assertSame(self::OPEN . 'Table">' . $table . '</div>', $this->wrapper()->wrap($table));
    }

    public function testTablesInCommentsScriptsAndAttributeValuesAreNotMarkup(): void
    {
        $html = '<!-- <table></table> --><script type="text/x-template"><table></table></script>'
            . '<p title="<table>">No table</p>';

        $this->assertSame($html, $this->wrapper()->wrap($html));
    }

    public function testATableThatIsNeverClosedIsLeftAsItIs(): void
    {
        $html = '<table><tr><td>1</td></tr><table><tr><td>2</td></tr></table>';

        $this->assertSame($html, $this->wrapper()->wrap($html));
    }

    public function testContentWithoutTablesIsReturnedAsItIs(): void
    {
        $html = '<p>Tablet &amp; phone</p>';

        $this->assertSame($html, $this->wrapper()->wrap($html));
    }
}
