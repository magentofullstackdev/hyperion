<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Model;

use Closure;
use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\Converter;
use Magentofullstackdev\HyperionImage\Model\Encoder\EncoderFactory;
use Magentofullstackdev\HyperionImage\Model\Encoder\EncoderInterface;
use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\FormatInterface;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\Model\PathResolver;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;
use Magentofullstackdev\HyperionImage\Model\Variants;
use Magentofullstackdev\HyperionImage\Test\Unit\LocalMediaStorageTrait;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * Runs the real converter over a temporary media tree with an encoder
 * double that writes `<target>.tmp` and renames it into place, the way
 * the GD and Imagick encoders do.
 *
 * @covers \Magentofullstackdev\HyperionImage\Model\Converter
 */
class ConverterTest extends TestCase
{
    use LocalMediaStorageTrait;

    private string $root = '';
    private string $source = '';
    /** @var Config&Stub */
    private Config $config;
    /** @var string[] content of the target seen by each encode call when it started */
    private array $seen = [];
    /** Runs inside the encode call, before the rename. */
    private ?Closure $duringEncode = null;
    private string $encoded = 'new';
    private bool $skipIfLarger = false;

    protected function setUp(): void
    {
        $this->root = sys_get_temp_dir() . '/hyperion-converter-' . bin2hex(random_bytes(4));
        $dir = $this->root . '/catalog/product/cache/0a1b2c/m/b';
        mkdir($dir, 0777, true);
        $this->source = $dir . '/mb01-blue-0.jpg';
        file_put_contents($this->source, str_repeat('j', 64));
        $this->config = $this->createStub(Config::class);
        $this->config->method('isEnabled')->willReturn(true);
        $this->config->method('isWebpEnabled')->willReturn(true);
        $this->config->method('isAvifEnabled')->willReturn(false);
        $this->config->method('getWebpQuality')->willReturn(80);
        $this->config->method('shouldSkipWebpIfLarger')->willReturnCallback(fn (): bool => $this->skipIfLarger);
        $this->seen = [];
        $this->duringEncode = null;
        $this->encoded = 'new';
        $this->skipIfLarger = false;
    }

    protected function tearDown(): void
    {
        if (!is_dir($this->root)) {
            return;
        }
        $entries = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($this->root, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::CHILD_FIRST
        );
        foreach ($entries as $entry) {
            $entry->isDir() ? rmdir($entry->getPathname()) : unlink($entry->getPathname());
        }
        rmdir($this->root);
    }

    public function testAForcedRunReplacesTheCompanionAndTheOldOneStaysReadableUntilTheRename(): void
    {
        $target = $this->source . '.webp';
        file_put_contents($target, 'old');
        $this->duringEncode = function (string $tmp) use ($target): void {
            self::assertFileExists($tmp, 'the new file is complete before it replaces the old one');
            self::assertSame('old', file_get_contents($target), 'the old companion still serves during the encode');
        };

        $results = $this->makeConverter()->convert($this->source, true);

        self::assertSame(['webp' => true], $results);
        self::assertSame(['old'], $this->seen);
        self::assertSame('new', file_get_contents($target));
        self::assertFileDoesNotExist($target . '.tmp');
        self::assertFileDoesNotExist($target . '.lock');
    }

    public function testAnExistingCompanionIsKeptWithoutForce(): void
    {
        $target = $this->source . '.webp';
        file_put_contents($target, 'old');
        touch($target, time() + 10);

        self::assertSame(['webp' => false], $this->makeConverter()->convert($this->source));
        self::assertSame([], $this->seen, 'no encode');
        self::assertSame('old', file_get_contents($target));
    }

    public function testAStaleCompanionIsEncodedAgainWithoutForceAndReplacedInPlace(): void
    {
        $target = $this->source . '.webp';
        file_put_contents($target, 'old');
        touch($target, 1700000000);
        touch($this->source, 1700000100);
        clearstatcache();

        self::assertSame(['webp' => true], $this->makeConverter()->convert($this->source));
        self::assertSame(['old'], $this->seen, 'the stale file was still there when the encode ran');
        self::assertSame('new', file_get_contents($target));
    }

    public function testAMissingCompanionIsEncoded(): void
    {
        self::assertSame(['webp' => true], $this->makeConverter()->convert($this->source));
        self::assertSame([''], $this->seen);
        self::assertSame('new', file_get_contents($this->source . '.webp'));
    }

    public function testADiscardedLargerCompanionLeavesAMarkerThatStopsTheNextAttempts(): void
    {
        $this->skipIfLarger = true;
        $this->encoded = str_repeat('w', 100);
        $target = $this->source . '.webp';
        touch($this->source, 1700000000);
        clearstatcache();

        self::assertSame(['webp' => false], $this->makeConverter()->convert($this->source));
        self::assertFileDoesNotExist($target);
        self::assertFileExists($target . '.skip');
        self::assertSame(0, filesize($target . '.skip'));

        self::assertSame(['webp' => false], $this->makeConverter()->convert($this->source));
        self::assertCount(1, $this->seen, 'the marker is honored: no second encode');

        touch($this->source, time() + 60);
        $this->encoded = 'small';
        clearstatcache();
        self::assertSame(['webp' => true], $this->makeConverter()->convert($this->source));
        self::assertCount(2, $this->seen, 'a newer source is tried again');
        self::assertSame('small', file_get_contents($target));
        self::assertFileDoesNotExist($target . '.skip', 'the marker goes with a kept companion');
    }

    public function testNothingConvertsOnRemoteStorage(): void
    {
        $converter = $this->makeConverter($this->remoteMediaStorage());

        self::assertSame([], $converter->convert($this->source, true));
        self::assertSame([], $this->seen);
    }

    private function makeConverter(?MediaStorage $storage = null): Converter
    {
        $storage ??= $this->localMediaStorage($this->root);
        $factory = $this->createStub(EncoderFactory::class);
        $factory->method('get')->willReturn($this->encoder());

        return new Converter(
            $this->config,
            new PathResolver(),
            $factory,
            new WebpFormat(),
            new AvifFormat(),
            $this->createStub(LoggerInterface::class),
            new Variants($this->config, new PathResolver(), new WebpFormat(), new AvifFormat(), $storage),
            $storage
        );
    }

    private function encoder(): EncoderInterface
    {
        $test = $this;

        return new class ($test) implements EncoderInterface {
            public function __construct(private readonly ConverterTest $test)
            {
            }

            public function supports(FormatInterface $format): bool
            {
                return true;
            }

            public function encode(
                string $sourcePath,
                string $targetPath,
                FormatInterface $format,
                int $quality,
                int $maxWidth = 0
            ): bool {
                return $this->test->runEncode($targetPath);
            }
        };
    }

    /**
     * The body of the encoder double: record what the target held, write
     * the temporary file, run the hook, rename.
     */
    public function runEncode(string $targetPath): bool
    {
        $this->seen[] = is_file($targetPath) ? (string) file_get_contents($targetPath) : '';
        $tmp = $targetPath . '.tmp';
        file_put_contents($tmp, $this->encoded);
        if ($this->duringEncode !== null) {
            ($this->duringEncode)($tmp);
        }

        return rename($tmp, $targetPath);
    }
}
