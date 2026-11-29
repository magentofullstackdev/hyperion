<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Console\Command;

use Magentofullstackdev\HyperionCore\Model\Security\ClientAddress;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;

/**
 * Prints the rate limit client key that a peer address and an X-Forwarded-For value
 * resolve to with the configured trusted proxies, so the proxy setup can be checked
 * without sending requests:
 *
 *   bin/magento hyperion:shield:whoami --peer=10.0.0.4 --xff="203.0.113.7, 10.0.0.2"
 *
 * Read only: nothing is counted, cached or logged.
 */
class ShieldWhoamiCommand extends Command
{
    public const NAME = 'hyperion:shield:whoami';
    private const OPTION_PEER = 'peer';
    private const OPTION_XFF = 'xff';

    private const REASONS = [
        ClientAddress::REASON_TRUSTED_PROXY => 'the peer is a trusted proxy: the rightmost forwarded address that is not one',
        ClientAddress::REASON_UNTRUSTED_PEER => 'the peer is not a trusted proxy: X-Forwarded-For is ignored',
        ClientAddress::REASON_PUBLIC_PEER => 'no trusted proxy configured and the peer is public: X-Forwarded-For is ignored',
        ClientAddress::REASON_UNCONFIGURED_PROXY => 'no trusted proxy configured and the peer is private: best effort'
            . ' (known proxies and at most one hop in the peer\'s subnet skipped)',
        ClientAddress::REASON_UNKNOWN => 'the peer is not a valid address: the request is not limited',
    ];

    /**
     * @param ClientAddress $clientAddress
     * @param string|null $name
     */
    public function __construct(
        private readonly ClientAddress $clientAddress,
        ?string $name = null
    ) {
        parent::__construct($name ?? self::NAME);
    }

    /**
     * @inheritdoc
     */
    protected function configure(): void
    {
        $this->setDescription('Prints the rate limit client key resolved for a peer address and an X-Forwarded-For value')
            ->addOption(self::OPTION_PEER, null, InputOption::VALUE_REQUIRED, 'The address PHP sees (REMOTE_ADDR)')
            ->addOption(self::OPTION_XFF, null, InputOption::VALUE_REQUIRED, 'The X-Forwarded-For header', '');
        parent::configure();
    }

    /**
     * @inheritdoc
     */
    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $peer = trim((string) $input->getOption(self::OPTION_PEER));
        if ($peer === '') {
            $output->writeln('<error>--peer is required (the address PHP sees, for example the Varnish address).</error>');
            return Command::INVALID;
        }
        $forwarded = (string) $input->getOption(self::OPTION_XFF);
        $resolved = $this->clientAddress->resolve($peer, $forwarded);
        $trusted = $this->clientAddress->trustedProxies();

        $output->writeln('Peer:            ' . ($resolved['peer'] !== '' ? $resolved['peer'] : '(invalid)'));
        $output->writeln('X-Forwarded-For: ' . ($resolved['chain'] !== [] ? implode(', ', $resolved['chain']) : '(none)'));
        $output->writeln('Trusted proxies: ' . ($trusted !== [] ? implode(', ', $trusted) : '(none)'));
        $output->writeln('Resolution:      ' . (self::REASONS[$resolved['reason']] ?? $resolved['reason']));
        $output->writeln('Client key:      ' . ($resolved['client'] !== '' ? $resolved['client'] : '(none)'));

        return Command::SUCCESS;
    }
}
