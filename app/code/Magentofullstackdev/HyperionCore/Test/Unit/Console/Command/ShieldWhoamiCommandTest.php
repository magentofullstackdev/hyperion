<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Console\Command;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\DeploymentConfig;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magentofullstackdev\HyperionCore\Console\Command\ShieldWhoamiCommand;
use Magentofullstackdev\HyperionCore\Model\Security\ClientAddress;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;

/**
 * @covers \Magentofullstackdev\HyperionCore\Console\Command\ShieldWhoamiCommand
 */
class ShieldWhoamiCommandTest extends TestCase
{
    public function testPrintsTheClientKeyResolvedWithTheConfiguredProxies(): void
    {
        $tester = new CommandTester($this->command('10.0.0.0/24'));

        $status = $tester->execute(['--peer' => '10.0.0.4', '--xff' => '203.0.113.7:5120, 10.0.0.2']);
        $display = $tester->getDisplay();

        self::assertSame(Command::SUCCESS, $status);
        self::assertStringContainsString('Trusted proxies: 10.0.0.0/24', $display);
        self::assertStringContainsString('X-Forwarded-For: 203.0.113.7, 10.0.0.2', $display);
        self::assertStringContainsString('the peer is a trusted proxy', $display);
        self::assertMatchesRegularExpression('/^Client key: +203\.0\.113\.7$/m', $display);
    }

    public function testWithoutProxiesAPrivatePeerShowsTheBestEffortKey(): void
    {
        $tester = new CommandTester($this->command(''));

        $tester->execute(['--peer' => '10.0.0.4', '--xff' => '8.8.8.8, 9.9.9.9, 10.0.0.2']);
        $display = $tester->getDisplay();

        self::assertStringContainsString('Trusted proxies: (none)', $display);
        self::assertStringContainsString('best effort', $display);
        self::assertMatchesRegularExpression('/^Client key: +10\.0\.0\.4\/9\.9\.9\.9$/m', $display);
    }

    public function testAMissingPeerIsAnInvalidInvocation(): void
    {
        $tester = new CommandTester($this->command(''));

        self::assertSame(Command::INVALID, $tester->execute(['--xff' => '203.0.113.7']));
        self::assertStringContainsString('--peer is required', $tester->getDisplay());
    }

    public function testTheCommandIsNamedForTheShield(): void
    {
        self::assertSame('hyperion:shield:whoami', $this->command('')->getName());
    }

    /**
     * A real resolver: the command adds no logic of its own to the resolution it prints.
     * The request is never read, so a stub that answers nothing proves the command uses
     * only the values it was given.
     */
    private function command(string $proxies): ShieldWhoamiCommand
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturn($proxies);

        return new ShieldWhoamiCommand(new ClientAddress(
            $this->createStub(HttpRequest::class),
            $scopeConfig,
            $this->createStub(DeploymentConfig::class),
            $this->createStub(CacheInterface::class),
            $this->createStub(LoggerInterface::class)
        ));
    }
}
