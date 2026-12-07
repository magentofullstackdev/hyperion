<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Test\Unit\Model;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\Exception\FileSystemException;
use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\ReadInterface;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheet;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheetKindCache;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class MediaStylesheetKindCacheTest extends TestCase
{
    private const LUMA = '.block-promo-wrapper .block-promo{float:left} .contact-info-number{font-size:18px}';
    private const MERCHANT = '.my-banner{float:left}';

    /** @var array{content: string, mtime: int, ino: int}|null the media file, null when there is none */
    private ?array $file = null;

    /** @var array<string, string> the application cache */
    private array $cache = [];

    /** @var int how many times the content of the media file was read */
    private int $reads = 0;

    /** @var int how many times an entry was written to the application cache */
    private int $saves = 0;

    /** @var bool whether reading the content fails as it does for a file php cannot open */
    private bool $unreadable = false;

    /** @var array{content: string, mtime: int, ino: int}|null the file put in place while the content is read */
    private ?array $writtenDuringRead = null;

    public function testAColdCallReadsTheFileAndStoresItsKind(): void
    {
        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 7];

        self::assertSame(MediaStylesheet::KIND_LUMA, $this->kindCache()->kind());
        self::assertSame(1, $this->reads);
        self::assertArrayHasKey(MediaStylesheetKindCache::CACHE_KEY, $this->cache);
    }

    public function testAWarmCallReadsNoContent(): void
    {
        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 7];
        $this->kindCache()->kind();
        $this->reads = 0;

        $kindCache = $this->kindCache();
        self::assertSame(MediaStylesheet::KIND_LUMA, $kindCache->kind());
        self::assertTrue($kindCache->isSampleFile());
        self::assertSame(0, $this->reads);
    }

    /**
     * @return array<string, array{0: array{content: string, mtime: int, ino: int}}>
     */
    public static function replacements(): array
    {
        $sameSize = str_pad(self::MERCHANT, strlen(self::LUMA));

        return [
            'a newer file of the same size' => [['content' => $sameSize, 'mtime' => 200, 'ino' => 7]],
            'a file of another size with the same time' => [['content' => self::MERCHANT, 'mtime' => 100, 'ino' => 7]],
        ];
    }

    /**
     * @param array{content: string, mtime: int, ino: int} $replacement
     */
    #[DataProvider('replacements')]
    public function testAReplacedFileIsReadAgainWithoutAFlush(array $replacement): void
    {
        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 7];
        self::assertTrue($this->kindCache()->isSampleFile());
        $this->reads = 0;
        $this->file = $replacement;

        self::assertSame(MediaStylesheet::KIND_OTHER, $this->kindCache()->kind());
        self::assertFalse($this->kindCache()->isSampleFile());
        self::assertSame(1, $this->reads, 'read once, then served from the cache');
    }

    public function testTheSameFileWithAnotherInodeIsServedFromTheEntry(): void
    {
        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 7];
        $this->kindCache()->kind();
        $this->reads = 0;
        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 8];

        self::assertSame(MediaStylesheet::KIND_LUMA, $this->kindCache()->kind());
        self::assertSame(0, $this->reads, 'a copy of the file on another server shares the entry');
    }

    public function testAnUnreadableFileKeepsItsLinkAndIsLoggedOnce(): void
    {
        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 7];
        $this->unreadable = true;
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())
            ->method('warning')
            ->with(self::stringContains('cannot be read'));

        $first = $this->kindCache($logger);
        self::assertSame(MediaStylesheet::KIND_OTHER, $first->kind());
        self::assertSame(1, $this->reads);
        self::assertArrayHasKey(MediaStylesheetKindCache::CACHE_KEY, $this->cache);
        self::assertStringStartsWith(
            MediaStylesheet::KIND_OTHER . '|',
            $this->cache[MediaStylesheetKindCache::CACHE_KEY]
        );

        $this->reads = 0;
        self::assertFalse($this->kindCache($logger)->isSampleFile());
        self::assertSame(0, $this->reads, 'the stored answer is used, the file is not tried again');
        self::assertSame(1, $this->saves, 'stored once');
    }

    public function testAnUnreadableFileIsReadAgainOnceItChanges(): void
    {
        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 7];
        $this->unreadable = true;
        $this->kindCache()->kind();
        $this->unreadable = false;
        $this->file = ['content' => self::LUMA, 'mtime' => 200, 'ino' => 7];

        self::assertSame(MediaStylesheet::KIND_LUMA, $this->kindCache()->kind());
    }

    public function testAFileThatBecomesReadableIsReadAgainWithTheSameTimeAndSize(): void
    {
        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 7];
        $this->unreadable = true;
        self::assertSame(MediaStylesheet::KIND_OTHER, $this->kindCache()->kind());
        $this->reads = 0;
        $this->unreadable = false;

        self::assertSame(MediaStylesheet::KIND_LUMA, $this->kindCache()->kind(), 'the repaired file is read again');
        self::assertSame(1, $this->reads);
        self::assertStringStartsWith(
            MediaStylesheet::KIND_LUMA . '|',
            $this->cache[MediaStylesheetKindCache::CACHE_KEY]
        );
    }

    public function testAFileThatCannotBeReadAndChangesWhileItIsReadIsLoggedAndNotStored(): void
    {
        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 7];
        $this->unreadable = true;
        $this->writtenDuringRead = ['content' => self::LUMA, 'mtime' => 200, 'ino' => 7];
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())
            ->method('debug')
            ->with(self::stringContains('cannot be read'));
        $logger->expects(self::never())->method('warning');

        self::assertSame(MediaStylesheet::KIND_OTHER, $this->kindCache($logger)->kind());
        self::assertArrayNotHasKey(MediaStylesheetKindCache::CACHE_KEY, $this->cache);
    }

    public function testAFileWrittenWhileItIsReadIsNotStored(): void
    {
        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 7];
        $this->writtenDuringRead = ['content' => self::MERCHANT, 'mtime' => 200, 'ino' => 7];

        self::assertSame(MediaStylesheet::KIND_OTHER, $this->kindCache()->kind(), 'the kind just read is answered');
        self::assertArrayNotHasKey(MediaStylesheetKindCache::CACHE_KEY, $this->cache);

        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 7];
        self::assertSame(
            MediaStylesheet::KIND_LUMA,
            $this->kindCache()->kind(),
            'the first file put back is not taken for the one read in between'
        );
    }

    public function testAMissingFileIsNeverRead(): void
    {
        self::assertSame(MediaStylesheet::KIND_MISSING, $this->kindCache()->kind());
        self::assertTrue($this->kindCache()->isSampleFile());
        self::assertSame(0, $this->reads);
    }

    public function testAFileThatAppearsIsRead(): void
    {
        $this->kindCache()->kind();
        $this->file = ['content' => self::MERCHANT, 'mtime' => 100, 'ino' => 7];

        self::assertSame(MediaStylesheet::KIND_OTHER, $this->kindCache()->kind());
        self::assertSame(1, $this->reads);
    }

    public function testARemovedFileCountsAsMissing(): void
    {
        $this->file = ['content' => self::MERCHANT, 'mtime' => 100, 'ino' => 7];
        $this->kindCache()->kind();
        $this->file = null;

        self::assertSame(MediaStylesheet::KIND_MISSING, $this->kindCache()->kind());
    }

    public function testAnEntryThatCannotBeParsedIsReplaced(): void
    {
        $this->file = ['content' => self::LUMA, 'mtime' => 100, 'ino' => 7];
        $this->cache[MediaStylesheetKindCache::CACHE_KEY] = 'garbage';

        self::assertSame(MediaStylesheet::KIND_LUMA, $this->kindCache()->kind());
        self::assertSame(1, $this->reads);
        self::assertStringStartsWith(
            MediaStylesheet::KIND_LUMA . '|',
            $this->cache[MediaStylesheetKindCache::CACHE_KEY]
        );
    }

    private function kindCache(?LoggerInterface $logger = null): MediaStylesheetKindCache
    {
        $media = $this->createStub(ReadInterface::class);
        $media->method('isFile')->willReturnCallback(
            fn ($path): bool => $path === MediaStylesheet::FILE && $this->file !== null
        );
        $media->method('isReadable')->willReturnCallback(
            fn ($path): bool => $path === MediaStylesheet::FILE && $this->file !== null && !$this->unreadable
        );
        $media->method('readFile')->willReturnCallback(function (): string {
            $this->reads++;
            if ($this->writtenDuringRead !== null) {
                $this->file = $this->writtenDuringRead;
                $this->writtenDuringRead = null;
            }
            if ($this->unreadable) {
                throw new FileSystemException(__('The file "%1" cannot be read', MediaStylesheet::FILE));
            }
            return (string) $this->file['content'];
        });
        $media->method('stat')->willReturnCallback(fn (): array => [
            'mtime' => $this->file['mtime'],
            'size' => strlen($this->file['content']),
            'ino' => $this->file['ino'],
        ]);
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryRead')->willReturn($media);

        $cache = $this->createStub(CacheInterface::class);
        $cache->method('load')->willReturnCallback(fn ($key): string|false => $this->cache[$key] ?? false);
        $cache->method('save')->willReturnCallback(function ($data, $key): bool {
            $this->saves++;
            $this->cache[$key] = $data;
            return true;
        });

        return new MediaStylesheetKindCache(
            $filesystem,
            new MediaStylesheet($filesystem),
            $cache,
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }
}
