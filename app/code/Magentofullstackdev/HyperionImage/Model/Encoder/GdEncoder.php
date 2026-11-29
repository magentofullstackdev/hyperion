<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Model\Encoder;

use GdImage;
use Magentofullstackdev\HyperionImage\Exception\EncoderException;
use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\FormatInterface;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;

/**
 * GD-backed fallback encoder. Used when the Imagick extension is
 * unavailable or when the admin has explicitly forced GD.
 *
 * WebP support is broadly available in the bundled GD on PHP 8.x.
 * AVIF additionally requires libavif at PHP compile time and the
 * `imageavif()` function -- many distro PHP packages ship without
 * it, so `supports(AvifFormat)` does the runtime probe rather than
 * trusting `gd_info()` alone.
 *
 * A JPEG is turned upright from its EXIF `Orientation` before encoding.
 *
 * Only JPEG and PNG sources are decoded: `PathResolver` admits no
 * other extension, so a file whose header says otherwise is refused.
 * The header is read first (`getimagesize`) and the pixel budget of
 * `hyperion_image/general/max_pixels` is checked BEFORE
 * `imagecreatefrom*` allocates the canvas: a decompression bomb (a
 * few kilobytes that declare a 30000 x 30000 canvas) never reaches
 * the decoder.
 *
 * Atomic write semantics match `ImagickEncoder` -- encode to a
 * `<target>.tmp` sibling then rename into place (`MediaStorage::writeFromLocal()`). One `finally`
 * releases the GD image and removes the `.tmp` file when it is still
 * on disk (that is, when the rename did not happen).
 */
class GdEncoder implements EncoderInterface
{
    public function __construct(
        private readonly Config $config,
        private readonly MediaStorage $mediaStorage
    ) {
    }

    public function supports(FormatInterface $format): bool
    {
        if (!extension_loaded('gd')) {
            return false;
        }
        $info = gd_info();
        return match (true) {
            $format instanceof WebpFormat => !empty($info['WebP Support']) && function_exists('imagewebp'),
            $format instanceof AvifFormat => !empty($info['AVIF Support']) && function_exists('imageavif'),
            default => false,
        };
    }

    public function encode(
        string $sourcePath,
        string $targetPath,
        FormatInterface $format,
        int $quality,
        int $maxWidth = 0
    ): bool {
        if (!$this->mediaStorage->exists($sourcePath)) {
            throw new EncoderException('Source file not found: ' . $sourcePath);
        }

        $tmpPath = $targetPath . '.tmp';
        $image = null;

        // getimagesize / imagecreatefrom* / image* writers emit E_WARNING
        // on bad input or an unwritable target. Wrap the whole encode in
        // a temporary error handler instead of `@` suppression (Magento
        // phpcs forbids the silence operator) so we can surface a clean
        // EncoderException without polluting the log with the underlying
        // "could not read image" warnings.
        set_error_handler(static fn (): bool => true);
        try {
            $info = getimagesize($sourcePath);
            if ($info === false) {
                throw new EncoderException('Cannot read image: ' . $sourcePath);
            }
            $this->assertWithinPixelBudget($sourcePath, (int) $info[0], (int) $info[1]);

            $image = match ($info[2]) {
                IMAGETYPE_JPEG => imagecreatefromjpeg($sourcePath),
                IMAGETYPE_PNG => imagecreatefrompng($sourcePath),
                default => false,
            };
            if (!$image instanceof GdImage) {
                $image = null;
                throw new EncoderException('Failed to load image as GD resource: ' . $sourcePath);
            }

            if ($info[2] === IMAGETYPE_JPEG) {
                $image = $this->applyExifOrientation($image, $sourcePath);
            }

            // Preserve PNG alpha channel for output formats that support it.
            if ($info[2] === IMAGETYPE_PNG) {
                imagepalettetotruecolor($image);
                imagealphablending($image, true);
                imagesavealpha($image, true);
            }

            if ($maxWidth > 0 && imagesx($image) > $maxWidth) {
                $scaled = imagescale($image, $maxWidth, -1, IMG_BICUBIC);
                if (!$scaled instanceof GdImage) {
                    throw new EncoderException('GD resize failed for ' . $sourcePath);
                }
                $image = $scaled;
                if ($info[2] === IMAGETYPE_PNG) {
                    imagealphablending($image, true);
                    imagesavealpha($image, true);
                }
            }

            $ok = match (true) {
                $format instanceof WebpFormat => imagewebp($image, $tmpPath, $quality),
                $format instanceof AvifFormat => imageavif($image, $tmpPath, $quality),
                default => false,
            };
            if (!$ok) {
                throw new EncoderException('GD encode failed for ' . $format->getName() . ': ' . $targetPath);
            }

            if (!$this->mediaStorage->writeFromLocal($tmpPath, $targetPath)) {
                throw new EncoderException('Atomic rename failed: ' . $targetPath);
            }

            return true;
        } finally {
            // A GdImage is freed with its last reference (imagedestroy() is a no-op since
            // PHP 8.0 and deprecated in 8.5).
            $image = null;
            // Still on disk only when the rename did not happen: a failed
            // or partial write, a refused rename, or an exception in between.
            $this->mediaStorage->delete($tmpPath);
            restore_error_handler();
        }
    }

    /**
     * A camera stores a rotated photo sideways and records the turn in its
     * EXIF `Orientation`; browsers apply it to the JPEG, but the companion
     * carries no EXIF, so the pixels are turned here (without the `exif`
     * extension the photo is encoded as stored).
     *
     * @throws EncoderException
     */
    private function applyExifOrientation(GdImage $image, string $sourcePath): GdImage
    {
        if (!function_exists('exif_read_data')) {
            return $image;
        }
        $exif = exif_read_data($sourcePath);
        $orientation = is_array($exif) ? (int) ($exif['Orientation'] ?? 1) : 1;
        // imagerotate() turns counterclockwise: -90 is a quarter turn clockwise.
        [$angle, $flip] = match ($orientation) {
            2 => [0, IMG_FLIP_HORIZONTAL],
            3 => [180, null],
            4 => [0, IMG_FLIP_VERTICAL],
            5 => [-90, IMG_FLIP_HORIZONTAL],
            6 => [-90, null],
            7 => [90, IMG_FLIP_HORIZONTAL],
            8 => [90, null],
            default => [0, null],
        };
        if ($angle !== 0) {
            $rotated = imagerotate($image, $angle, 0);
            if (!$rotated instanceof GdImage) {
                throw new EncoderException('GD rotation failed for ' . $sourcePath);
            }
            $image = $rotated;
        }
        if ($flip !== null && !imageflip($image, $flip)) {
            throw new EncoderException('GD flip failed for ' . $sourcePath);
        }

        return $image;
    }

    /**
     * Refuse a source whose header declares no canvas or more pixels
     * than the configured budget (0 = no budget).
     *
     * @throws EncoderException
     */
    private function assertWithinPixelBudget(string $sourcePath, int $width, int $height): void
    {
        if ($width <= 0 || $height <= 0) {
            throw new EncoderException('Image declares no canvas: ' . $sourcePath);
        }
        $maxPixels = $this->config->getMaxPixels();
        if ($maxPixels > 0 && $width * $height > $maxPixels) {
            throw new EncoderException(sprintf(
                'Image exceeds the pixel budget (%d x %d = %d > %d): %s',
                $width,
                $height,
                $width * $height,
                $maxPixels,
                $sourcePath
            ));
        }
    }
}
