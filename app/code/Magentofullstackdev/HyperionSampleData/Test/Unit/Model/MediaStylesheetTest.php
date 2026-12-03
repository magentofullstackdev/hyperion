<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Test\Unit\Model;

use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\WriteInterface;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheet;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class MediaStylesheetTest extends TestCase
{
    private const LUMA = '.block-promo-wrapper .block-promo{float:left} .contact-info-number{font-size:18px}';
    private const MODULE_COPY = '/* Hyperion: replaces the Luma sample data stylesheet (fixtures). */ .blocks-promo{}';
    private const MERCHANT = '.my-banner{float:left}';

    /** @var array<string, string> media files by path */
    private array $files = [];

    /**
     * @return array<string, array{0: ?string, 1: string}>
     */
    public static function files(): array
    {
        return [
            'no file' => [null, MediaStylesheet::KIND_MISSING],
            'the Luma sample data file' => [self::LUMA, MediaStylesheet::KIND_LUMA],
            'the copy the module wrote' => [self::MODULE_COPY, MediaStylesheet::KIND_MODULE_COPY],
            'the sheet without rules' => [MediaStylesheet::EMPTY_SHEET, MediaStylesheet::KIND_EMPTY_SHEET],
            'a stylesheet of the merchant' => [self::MERCHANT, MediaStylesheet::KIND_OTHER],
            'a file with a single sample selector' => ['.contact-info-number{}', MediaStylesheet::KIND_OTHER],
        ];
    }

    #[DataProvider('files')]
    public function testTheKindOfTheMediaFileIsRecognized(?string $content, string $kind): void
    {
        if ($content !== null) {
            $this->files[MediaStylesheet::FILE] = $content;
        }
        $stylesheet = $this->stylesheet();

        self::assertSame($kind, $stylesheet->kind());
        self::assertSame($kind !== MediaStylesheet::KIND_OTHER, $stylesheet->isSampleFile());
    }

    public function testTheLumaOriginalIsMovedBackOverTheModuleCopy(): void
    {
        $this->files = [MediaStylesheet::FILE => self::MODULE_COPY, MediaStylesheet::BACKUP_FILE => self::LUMA];

        self::assertTrue($this->stylesheet()->neutralize(true));
        self::assertSame([MediaStylesheet::FILE => self::LUMA], $this->files);
    }

    public function testWithoutTheLumaOriginalTheModuleCopyBecomesASheetWithoutRules(): void
    {
        $this->files = [MediaStylesheet::FILE => self::MODULE_COPY];

        self::assertTrue($this->stylesheet()->neutralize(false));
        self::assertSame([MediaStylesheet::FILE => MediaStylesheet::EMPTY_SHEET], $this->files);
        self::assertStringNotContainsString('{', MediaStylesheet::EMPTY_SHEET, 'the sheet holds no rule');
    }

    public function testWithoutTheLumaOriginalTheModuleCopyStaysWhileAStoreViewLinksIt(): void
    {
        $this->files = [MediaStylesheet::FILE => self::MODULE_COPY];

        self::assertFalse($this->stylesheet()->neutralize(true));
        self::assertSame([MediaStylesheet::FILE => self::MODULE_COPY], $this->files);
    }

    public function testABackupThatIsNotTheLumaOriginalIsNotRestored(): void
    {
        $this->files = [MediaStylesheet::FILE => self::MODULE_COPY, MediaStylesheet::BACKUP_FILE => self::MERCHANT];

        self::assertTrue($this->stylesheet()->neutralize(false));
        self::assertSame(
            [MediaStylesheet::FILE => MediaStylesheet::EMPTY_SHEET, MediaStylesheet::BACKUP_FILE => self::MERCHANT],
            $this->files
        );
    }

    /**
     * @return array<string, array{0: array<string, string>}>
     */
    public static function untouchedFiles(): array
    {
        return [
            'no file' => [[]],
            'the Luma sample data file' => [[MediaStylesheet::FILE => self::LUMA]],
            'the sheet without rules' => [[MediaStylesheet::FILE => MediaStylesheet::EMPTY_SHEET]],
            'a stylesheet of the merchant next to a backup' => [
                [MediaStylesheet::FILE => self::MERCHANT, MediaStylesheet::BACKUP_FILE => self::LUMA],
            ],
        ];
    }

    /**
     * @param array<string, string> $files
     */
    #[DataProvider('untouchedFiles')]
    public function testOnlyTheModuleCopyIsEverReplaced(array $files): void
    {
        $this->files = $files;

        self::assertFalse($this->stylesheet()->neutralize(false));
        self::assertSame($files, $this->files);
    }

    public function testASecondRunChangesNothing(): void
    {
        $this->files = [MediaStylesheet::FILE => self::MODULE_COPY, MediaStylesheet::BACKUP_FILE => self::LUMA];
        $stylesheet = $this->stylesheet();
        $stylesheet->neutralize(false);
        $after = $this->files;

        self::assertFalse($stylesheet->neutralize(false));
        self::assertSame($after, $this->files);
    }

    private function stylesheet(): MediaStylesheet
    {
        $media = $this->createStub(WriteInterface::class);
        $media->method('isFile')->willReturnCallback(fn ($path): bool => isset($this->files[$path]));
        $media->method('readFile')->willReturnCallback(fn ($path): string => $this->files[$path]);
        $media->method('writeFile')->willReturnCallback(function ($path, $content): int {
            $this->files[$path] = $content;
            return strlen($content);
        });
        $media->method('renameFile')->willReturnCallback(function ($path, $newPath): bool {
            $this->files[$newPath] = $this->files[$path];
            unset($this->files[$path]);
            return true;
        });
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryRead')
            ->willReturnMap([[DirectoryList::MEDIA, Filesystem\DriverPool::FILE, $media]]);
        $filesystem->method('getDirectoryWrite')
            ->willReturnMap([[DirectoryList::MEDIA, Filesystem\DriverPool::FILE, $media]]);

        return new MediaStylesheet($filesystem);
    }
}
