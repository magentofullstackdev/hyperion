<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit\Block\Adminhtml\Group;

use Magento\Backend\Block\Widget\Context;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Escaper;
use Magento\Framework\UrlInterface;
use Magentofullstackdev\HyperionMegaMenu\Block\Adminhtml\Group\DeleteButton;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionMegaMenu\Block\Adminhtml\Group\DeleteButton
 */
class DeleteButtonTest extends TestCase
{
    public function testTheConfirmationAndTheUrlAreEscapedForTheJavaScriptString(): void
    {
        $data = $this->button(3)->getButtonData();

        self::assertSame(
            "deleteConfirm('js(Delete this menu group and every item in it?)', 'js(https://example.test/admin/delete/group_id/3/)', {data: {}})",
            $data['on_click']
        );
    }

    public function testANewGroupHasNoDeleteButton(): void
    {
        self::assertSame([], $this->button(0)->getButtonData());
    }

    private function button(int $groupId): DeleteButton
    {
        $request = $this->createStub(RequestInterface::class);
        $request->method('getParam')->willReturn((string) $groupId);
        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturnCallback(
            static fn (string $route, array $params): string => 'https://example.test/admin/delete/group_id/' . $params['group_id'] . '/'
        );
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeJs')->willReturnCallback(static fn ($value): string => 'js(' . $value . ')');
        $context = $this->createStub(Context::class);
        $context->method('getRequest')->willReturn($request);
        $context->method('getUrlBuilder')->willReturn($urlBuilder);
        $context->method('getEscaper')->willReturn($escaper);

        return new DeleteButton($context);
    }
}
