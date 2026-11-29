<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Console\Command;

use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\App\State;
use Magentofullstackdev\HyperionImage\Cache\BatchInvalidator;
use Magentofullstackdev\HyperionImage\Console\Command\ConvertCommand;
use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\Model\PathResolver;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;
use Magentofullstackdev\HyperionImage\Model\Variants;
use Magentofullstackdev\HyperionImage\Service\ConversionService;
use Magentofullstackdev\HyperionImage\Test\Unit\LocalMediaStorageTrait;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;

/**
 * @covers \Magentofullstackdev\HyperionImage\Console\Command\ConvertCommand
 */
class ConvertCommandTest extends TestCase
{
    use LocalMediaStorageTrait;

    public function testRemoteStorageEndsTheRunWithTheNoticeAndSuccess(): void
    {
        $service = $this->createMock(ConversionService::class);
        $service->expects(self::never())->method('convertSync');
        $directoryList = $this->createMock(DirectoryList::class);
        $directoryList->expects(self::never())->method('getPath');

        $tester = new CommandTester($this->makeCommand($service, $directoryList, $this->remoteMediaStorage()));
        $code = $tester->execute([]);

        self::assertSame(Command::SUCCESS, $code);
        self::assertStringContainsString(MediaStorage::REMOTE_WARNING, $tester->getDisplay());
    }

    private function makeCommand(
        ConversionService $service,
        DirectoryList $directoryList,
        MediaStorage $storage
    ): ConvertCommand {
        $config = $this->createStub(Config::class);

        return new ConvertCommand(
            $this->createStub(State::class),
            $directoryList,
            $service,
            new PathResolver(),
            new Variants($config, new PathResolver(), new WebpFormat(), new AvifFormat(), $storage),
            $this->createStub(BatchInvalidator::class),
            $this->createStub(LoggerInterface::class),
            $storage
        );
    }
}
