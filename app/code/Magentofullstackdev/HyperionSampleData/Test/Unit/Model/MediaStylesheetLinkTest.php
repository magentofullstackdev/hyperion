<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Test\Unit\Model;

use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheetLink;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class MediaStylesheetLinkTest extends TestCase
{
    /** The link exactly as the Luma sample data writes it. */
    private const LINK = '<link  rel="stylesheet" type="text/css"  media="all" href="{{MEDIA_URL}}styles.css" />';
    private const MEDIA_URL = 'https://shop.example/media/';
    private const SCRIPT = '<script type="text/javascript">window.x=1</script>';

    /**
     * @return array<string, array{0: string, 1: string, 2: string}>
     */
    public static function values(): array
    {
        return [
            'the link alone' => [self::LINK, '', ''],
            'the link between other includes' => [
                self::SCRIPT . "\n" . self::LINK . "\n" . '<meta name="x" content="y">',
                '',
                self::SCRIPT . "\n" . '<meta name="x" content="y">',
            ],
            'the link first, a newline kept before the next include' => [
                self::LINK . "\n" . self::SCRIPT,
                '',
                "\n" . self::SCRIPT,
            ],
            'the link in upper case' => [strtoupper(self::LINK), '', ''],
            'the link written twice' => [self::LINK . self::SCRIPT . self::LINK, '', self::SCRIPT],
            'the link with the placeholder replaced' => [
                self::SCRIPT . '<link rel="stylesheet" href="' . self::MEDIA_URL . 'styles.css" />',
                self::MEDIA_URL,
                self::SCRIPT,
            ],
            'a link to another media file' => [
                '<link rel="stylesheet" href="{{MEDIA_URL}}brand.css" />',
                self::MEDIA_URL,
                '<link rel="stylesheet" href="{{MEDIA_URL}}brand.css" />',
            ],
            'a link to a longer file name' => [
                '<link rel="stylesheet" href="{{MEDIA_URL}}styles.css.bak" />',
                '',
                '<link rel="stylesheet" href="{{MEDIA_URL}}styles.css.bak" />',
            ],
            'a styles.css of another host' => [
                '<link rel="stylesheet" href="https://cdn.example/styles.css" />',
                self::MEDIA_URL,
                '<link rel="stylesheet" href="https://cdn.example/styles.css" />',
            ],
            'the resolved URL without the media URL given' => [
                '<link rel="stylesheet" href="' . self::MEDIA_URL . 'styles.css" />',
                '',
                '<link rel="stylesheet" href="' . self::MEDIA_URL . 'styles.css" />',
            ],
            'no include' => ['', self::MEDIA_URL, ''],
        ];
    }

    #[DataProvider('values')]
    public function testOnlyTheLinkToTheMediaStylesheetIsRemoved(
        string $value,
        string $mediaUrl,
        string $expected
    ): void {
        self::assertSame($expected, (new MediaStylesheetLink())->remove($value, $mediaUrl));
    }
}
