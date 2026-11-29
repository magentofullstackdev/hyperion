<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Model\Storage;

use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\WriteInterface;
use Magento\Framework\Filesystem\DriverInterface;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;
use Magentofullstackdev\HyperionImage\Test\Unit\LocalMediaStorageTrait;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;
use RuntimeException;

/**
 * @covers \Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage
 */
class MediaStorageTest extends TestCase
{
    use LocalMediaStorageTrait;

    private string $root = '';

    protected function setUp(): void
    {
        $this->root = sys_get_temp_dir() . '/hyperion-media-' . bin2hex(random_bytes(4));
        mkdir($this->root . '/wysiwyg', 0777, true);
    }

    protected function tearDown(): void
    {
        foreach ([$this->root, $this->root . '-outside'] as $dir) {
            if (!is_dir($dir)) {
                continue;
            }
            $entries = new \RecursiveIteratorIterator(
                new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS),
                \RecursiveIteratorIterator::CHILD_FIRST
            );
            foreach ($entries as $entry) {
                $entry->isDir() && !$entry->isLink() ? rmdir($entry->getPathname()) : unlink($entry->getPathname());
            }
            rmdir($dir);
        }
    }

    public function testLocalStorageAnswersWithThePlainFileFunctions(): void
    {
        $storage = $this->localMediaStorage($this->root);
        $file = $this->root . '/wysiwyg/banner.jpg';
        file_put_contents($file, 'twelve bytes');
        touch($file, 1700000000);

        self::assertFalse($storage->isRemote());
        self::assertTrue($storage->isFile($file));
        self::assertTrue($storage->exists($file));
        self::assertFalse($storage->isFile($this->root . '/wysiwyg'), 'a directory is not a file');
        self::assertTrue($storage->exists($this->root . '/wysiwyg'), 'but it exists');
        self::assertSame(['size' => 12, 'mtime' => 1700000000], $storage->stat($file));
        self::assertNull($storage->stat($this->root . '/wysiwyg/absent.jpg'));
        self::assertSame($file, $storage->readToLocalTemp($file), 'no copy on local storage');
        self::assertTrue($storage->delete($file));
        self::assertFileDoesNotExist($file);
        self::assertFalse($storage->delete($file), 'a missing file is not an error');
    }

    public function testWriteFromLocalRenamesOverTheExistingFile(): void
    {
        $storage = $this->localMediaStorage($this->root);
        $target = $this->root . '/wysiwyg/banner.jpg.webp';
        file_put_contents($target, 'old');
        file_put_contents($target . '.tmp', 'new');

        self::assertTrue($storage->writeFromLocal($target . '.tmp', $target));
        self::assertSame('new', file_get_contents($target));
        self::assertFileDoesNotExist($target . '.tmp');
        self::assertFalse($storage->writeFromLocal($target . '.tmp', $target), 'nothing left to move');
    }

    public function testRelativePathIsContainedInTheMediaRoot(): void
    {
        $storage = $this->localMediaStorage($this->root);

        self::assertSame('wysiwyg/banner.jpg', $storage->getRelativePath($this->root . '/wysiwyg/banner.jpg'));
        self::assertNull($storage->getRelativePath($this->root . '/wysiwyg/../../etc/passwd'));
        self::assertNull($storage->getRelativePath($this->root . '-other/wysiwyg/banner.jpg'), 'a sibling prefix');
        self::assertNull($storage->getRelativePath('/etc/passwd'));
        self::assertNull($storage->getRelativePath($this->root));
        self::assertNull($storage->getRelativePath($this->root . '//etc/passwd'));
        self::assertSame($this->root . '/wysiwyg/banner.jpg', $storage->getAbsolutePath('/wysiwyg/banner.jpg'));
    }

    public function testASymbolicLinkLeavingTheMediaRootIsNotContained(): void
    {
        mkdir($this->root . '-outside');
        file_put_contents($this->root . '-outside/secret.jpg', 'x');
        symlink($this->root . '-outside', $this->root . '/wysiwyg/link');
        $storage = $this->localMediaStorage($this->root);

        self::assertNull($storage->getRelativePath($this->root . '/wysiwyg/link/secret.jpg'));
    }

    public function testAnotherDriverIsRemoteAndWarnsOncePerProcess(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(MediaStorage::REMOTE_WARNING);
        $storage = $this->remoteMediaStorage($logger);

        self::assertTrue($storage->isRemote());
        self::assertTrue($storage->isRemote());
        self::assertTrue($storage->isRemote());
    }

    public function testRemoteOperationsGoThroughTheMediaDirectory(): void
    {
        $directory = $this->createMock(WriteInterface::class);
        $directory->method('getDriver')->willReturn($this->createStub(DriverInterface::class));
        $directory->method('getAbsolutePath')->willReturnCallback(
            static fn ($path = null): string => 's3://bucket/media/' . ltrim((string) $path, '/')
        );
        $directory->expects(self::once())->method('isFile')->with('wysiwyg/banner.jpg')->willReturn(true);
        $directory->expects(self::exactly(2))->method('isExist')->with('wysiwyg/banner.jpg')->willReturn(true);
        $directory->expects(self::once())->method('stat')->with('wysiwyg/banner.jpg')
            ->willReturn(['size' => 5, 'mtime' => 9]);
        $directory->expects(self::once())->method('delete')->with('wysiwyg/banner.jpg')->willReturn(true);
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryWrite')->willReturn($directory);
        $storage = new MediaStorage($filesystem, $this->createStub(LoggerInterface::class));

        $path = 's3://bucket/media/wysiwyg/banner.jpg';
        self::assertTrue($storage->isFile($path));
        self::assertTrue($storage->exists($path));
        self::assertSame(['size' => 5, 'mtime' => 9], $storage->stat($path));
        self::assertTrue($storage->delete($path));
    }

    public function testAnUnreadableDriverCountsAsLocalAndIsLogged(): void
    {
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryWrite')->willThrowException(new RuntimeException('no media'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $logger->expects(self::never())->method('warning');

        self::assertFalse((new MediaStorage($filesystem, $logger))->isRemote());
    }
}
