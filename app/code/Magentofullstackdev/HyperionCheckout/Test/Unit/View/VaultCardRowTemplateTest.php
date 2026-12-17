<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\View;

use Magento\Framework\Escaper;
use Magento\Vault\Api\Data\PaymentTokenInterface;
use Magento\Vault\Block\AbstractCardRenderer;
use Magentofullstackdev\HyperionCheckout\ViewModel\VaultManagement;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A stored card row of the Stored Payment Methods page names the wallet a
 * card was stored through, so it is told apart from a card entered by hand,
 * and says in words what its logo and its place in the table show.
 *
 * @coversNothing
 */
class VaultCardRowTemplateTest extends TestCase
{
    private const TEMPLATE = '/app/design/frontend/Magentofullstackdev/hyperion/Magento_Vault/templates/customer_account/credit_card.phtml';

    /**
     * @return array<string, array{0: string, 1: string|null}>
     */
    public static function methods(): array
    {
        return [
            'a card entered by hand' => ['braintree', null],
            'a Google Pay card' => ['braintree_googlepay', 'Google Pay'],
            'an Apple Pay card' => ['braintree_applepay', 'Apple Pay'],
            'a card of another gateway' => ['payment_services_paypal_vault', null],
        ];
    }

    #[DataProvider('methods')]
    public function testTheRowNamesTheWalletOfTheCard(string $method, ?string $label): void
    {
        $html = $this->render($method);

        if ($label === null) {
            self::assertStringNotContainsString('data-hyperion-vault-wallet', $html);
            return;
        }
        self::assertMatchesRegularExpression(
            '#<td class="col card-type">.*<span[^>]*data-hyperion-vault-wallet>' . $label . '</span>\s*</td>#s',
            $html
        );
    }

    public function testTheLogoIsNamedByTheCardTypeAndDeleteByTheCard(): void
    {
        $html = $this->render('braintree');

        self::assertMatchesRegularExpression('#<img [^>]*alt="Visa"#s', $html);
        self::assertMatchesRegularExpression('#data-hyperion-vault-delete>\s*Delete <span class="sr-only">ending 1111</span>#', $html);
    }

    public function testATypeWithoutALogoIsWrittenAsText(): void
    {
        $html = $this->render('braintree', '');

        self::assertStringNotContainsString('<img', $html);
        self::assertMatchesRegularExpression('#<td class="col card-type">\s*Visa\s*</td>#', $html);
    }

    private function render(string $method, string $iconUrl = 'https://shop.test/visa.png'): string
    {
        $file = dirname(__DIR__, 7) . self::TEMPLATE;
        if (!is_file($file)) {
            self::markTestSkipped('The Hyperion theme sources are not next to this module.');
        }
        $token = $this->createStub(PaymentTokenInterface::class);
        $token->method('getPaymentMethodCode')->willReturn($method);
        $token->method('getPublicHash')->willReturn('hash');
        $token->method('getTokenDetails')->willReturn('{"type":"VI"}');
        $block = $this->createStub(AbstractCardRenderer::class);
        $block->method('getToken')->willReturn($token);
        $block->method('getNumberLast4Digits')->willReturn('1111');
        $block->method('getExpDate')->willReturn('12/2030');
        $block->method('getIconUrl')->willReturn($iconUrl);
        $block->method('getIconWidth')->willReturn(46);
        $block->method('getIconHeight')->willReturn(30);
        $block->method('getUrl')->willReturn('https://shop.test/vault/cards/deleteaction/');
        $block->method('getBlockHtml')->willReturn('');
        $cards = $this->createStub(VaultManagement::class);
        $cards->method('getCardTypeName')->willReturnMap([['{"type":"VI"}', 'Visa']]);
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('optional')->willReturnMap([[VaultManagement::class, $cards]]);
        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);
        $escaper->method('escapeUrl')->willReturnCallback($escape);
        $escaper->method('escapeHtml')->willReturnCallback($escape);

        ob_start();
        try {
            (static function ($block, $escaper, $viewModels, string $file): void {
                include $file;
            })($block, $escaper, $viewModels, $file);
        } finally {
            $html = (string) ob_get_clean();
        }
        return $html;
    }
}
