<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSamplePsp\Test\Unit\Model\Hyperion;

use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionCheckout\Model\Extension\EntryRules;
use Magentofullstackdev\HyperionSamplePsp\Model\Config;
use Magentofullstackdev\HyperionSamplePsp\Model\Hyperion\WalletOptions;
use PHPUnit\Framework\TestCase;

class WalletOptionsTest extends TestCase
{
    private const WALLETS = [Config::WALLET_ALPHA, Config::WALLET_BETA, Config::WALLET_GAMMA];

    public function testTheOfferedWalletsHaveTheirOwnTitles(): void
    {
        $options = new WalletOptions();
        $quote = $this->createStub(CartInterface::class);

        $alpha = $options->getMethodOptions($quote, Config::WALLET_ALPHA);
        $beta = $options->getMethodOptions($quote, Config::WALLET_BETA);

        self::assertSame(['title', 'description', 'logo'], array_keys($alpha));
        self::assertSame(['title', 'description'], array_keys($beta));
        self::assertNotSame($alpha['title'] ?? null, $beta['title'] ?? null);
        self::assertFileExists(
            dirname(__DIR__, 4) . '/view/frontend/web/' . explode('::', $alpha['logo'] ?? '::')[1]
        );
    }

    public function testTheGammaWalletIsWithheld(): void
    {
        $this->expectException(SkipExtensionException::class);

        (new WalletOptions())->getMethodOptions($this->createStub(CartInterface::class), Config::WALLET_GAMMA);
    }

    public function testThePatternOfTheEntryServesEveryWalletAndNoOtherMethod(): void
    {
        $xml = simplexml_load_file(dirname(__DIR__, 4) . '/etc/frontend/di.xml');
        self::assertNotFalse($xml);
        $pattern = (string) ($xml->xpath('//item[@name="hyperion_sample_wallet"]/item[@name="pattern"]') ?: [''])[0];

        foreach (self::WALLETS as $code) {
            self::assertTrue(EntryRules::matchesWhole($pattern, $code), $code);
        }
        self::assertFalse(EntryRules::matchesWhole($pattern, Config::REDIRECT));
    }

    public function testTheWalletsAreConfiguredWithOneTitleAndSwitchedOff(): void
    {
        $xml = simplexml_load_file(dirname(__DIR__, 4) . '/etc/config.xml');
        self::assertNotFalse($xml);
        foreach (self::WALLETS as $code) {
            self::assertSame('Sample Wallet', (string) $xml->default->payment->{$code}->title, $code);
            self::assertSame('0', (string) $xml->default->payment->{$code}->active, $code);
        }
    }
}
