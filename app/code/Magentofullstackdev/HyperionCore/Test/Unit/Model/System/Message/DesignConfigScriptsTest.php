<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\System\Message;

use Magento\Framework\AuthorizationInterface;
use Magento\Framework\Escaper;
use Magento\Framework\Notification\MessageInterface;
use Magentofullstackdev\HyperionCore\Model\Design\InlineScriptFields;
use Magentofullstackdev\HyperionCore\Model\System\Message\DesignConfigScripts;
use PHPUnit\Framework\TestCase;

/**
 * The admin system message about scripts in the design configuration: shown to
 * allowed users, names the fields and at most ten store views, an identity
 * that changes with the list.
 *
 * @covers \Magentofullstackdev\HyperionCore\Model\System\Message\DesignConfigScripts
 */
class DesignConfigScriptsTest extends TestCase
{
    private const HEAD = InlineScriptFields::PATH_HEAD_INCLUDES;
    private const FOOTER = InlineScriptFields::PATH_ABSOLUTE_FOOTER;

    public function testNamesTheFieldAndTheStoreView(): void
    {
        $message = $this->message([[self::HEAD, 2]]);

        self::assertTrue($message->isDisplayed());
        self::assertSame(
            'Hyperion: the design configuration holds a script in Scripts and Style Sheets (Store 2). It loads on'
            . ' every page without the cookie consent and without a load policy, and the checkout page refuses inline'
            . ' scripts. Use a Google Tag Manager container or a module instead: see docs/third-party-scripts.md of'
            . ' the theme.',
            $message->getText()
        );
    }

    public function testNamesEachFieldAndEachStoreViewOnce(): void
    {
        $text = $this->message([[self::HEAD, 1], [self::FOOTER, 1], [self::FOOTER, 2]])->getText();

        self::assertStringContainsString(
            'a script in Scripts and Style Sheets, Miscellaneous HTML (Store 1, Store 2).',
            $text
        );
    }

    public function testNamesTenStoreViewsAndCountsTheRest(): void
    {
        $pairs = [];
        for ($storeId = 1; $storeId <= 13; $storeId++) {
            $pairs[] = [self::HEAD, $storeId];
            $pairs[] = [self::FOOTER, $storeId];
        }
        $text = $this->message($pairs)->getText();

        self::assertStringContainsString('Store 9, Store 10 and 3 more).', $text);
        self::assertStringNotContainsString('Store 11', $text);
    }

    public function testAStoreViewNameIsPrintedAsTextNotAsMarkup(): void
    {
        $text = $this->message([[self::HEAD, 1]], [1 => 'Outlet <img src=x onerror=alert(1)> & "Sale"'])->getText();

        self::assertStringContainsString('(Outlet &lt;img src=x onerror=alert(1)&gt; &amp; &quot;Sale&quot;).', $text);
        self::assertStringNotContainsString('<img', $text);
    }

    public function testNothingIsDisplayedWithoutTheConfigurationResource(): void
    {
        $authorization = $this->createMock(AuthorizationInterface::class);
        $authorization->expects(self::once())
            ->method('isAllowed')
            ->with('Magentofullstackdev_HyperionCore::config')
            ->willReturn(false);

        self::assertFalse((new DesignConfigScripts($this->fields([[self::HEAD, 1]]), $authorization, new Escaper()))
                ->isDisplayed());
    }

    public function testNothingIsDisplayedWhenNoFieldHoldsAScript(): void
    {
        self::assertFalse($this->message([])->isDisplayed());
    }

    public function testTheIdentityChangesWithTheList(): void
    {
        $first = $this->message([[self::HEAD, 1]])->getIdentity();

        self::assertSame($first, $this->message([[self::HEAD, 1]])->getIdentity());
        self::assertNotSame($first, $this->message([[self::FOOTER, 1]])->getIdentity());
        self::assertNotSame($first, $this->message([[self::HEAD, 2]])->getIdentity());
        self::assertNotSame($first, $this->message([[self::HEAD, 1], [self::HEAD, 2]])->getIdentity());
    }

    public function testTheSeverityIsMajorAndNotCritical(): void
    {
        self::assertSame(MessageInterface::SEVERITY_MAJOR, $this->message([])->getSeverity());
    }

    /**
     * @param list<array{0: string, 1: int}> $pairs path and store id
     * @param array<int, string> $names store view names by store id, "Store <id>" otherwise
     */
    private function message(array $pairs, array $names = []): DesignConfigScripts
    {
        $authorization = $this->createStub(AuthorizationInterface::class);
        $authorization->method('isAllowed')->willReturn(true);

        return new DesignConfigScripts($this->fields($pairs, $names), $authorization, new Escaper());
    }

    /**
     * @param list<array{0: string, 1: int}> $pairs path and store id
     * @param array<int, string> $names store view names by store id, "Store <id>" otherwise
     */
    private function fields(array $pairs, array $names = []): InlineScriptFields
    {
        $rows = [];
        foreach ($pairs as [$path, $storeId]) {
            $rows[] = ['path' => $path, 'store' => $names[$storeId] ?? 'Store ' . $storeId, 'store_id' => $storeId];
        }
        $fields = $this->createStub(InlineScriptFields::class);
        $fields->method('getPairs')->willReturn($rows);

        return $fields;
    }
}
