<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Model\Encoder;

use Imagick;
use ImagickException;
use Magentofullstackdev\HyperionImage\Exception\EncoderException;
use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\FormatInterface;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;

/**
 * Imagick-backed encoder. Preferred over GD when the extension is
 * loaded because:
 *   - AVIF is supported through ImageMagick's libheif delegate; GD
 *     needs `imageavif()` which is missing from many distros.
 *   - Quality / speed tuning (the `heic:speed` option) is exposed
 *     for AVIF, where GD only takes a quality int.
 *
 * A camera photo is turned upright from its EXIF `Orientation`
 * (`autoOrient()`); its ICC profile is kept.
 *
 * The header is read first (`getimagesize`): it names the coder the
 * source is decoded with (`jpeg:` or `png:`, never ImageMagick's own
 * guess) and the pixel budget of `hyperion_image/general/max_pixels` is
 * checked BEFORE `readImage` decodes it, so a decompression bomb never
 * allocates its canvas. Memory and area are bounded per decode.
 *
 * Writes atomically: encodes to `<target>.tmp` then renames into
 * place so a crash mid-encode never leaves a half-written file
 * for the web server to serve. One `finally` releases the Imagick
 * object and removes the `.tmp` file when it is still on disk (that
 * is, when the rename did not happen).
 */
class ImagickEncoder implements EncoderInterface
{
    /** Pixel cache kept in memory; beyond it ImageMagick spills to its disk cache. */
    private const MEMORY_LIMIT = 268435456;

    /** The ImageMagick coder of every source type the module converts. */
    private const CODERS = [IMAGETYPE_JPEG => 'jpeg', IMAGETYPE_PNG => 'png'];

    public function __construct(
        private readonly Config $config,
        private readonly MediaStorage $mediaStorage
    ) {
    }

    public function supports(FormatInterface $format): bool
    {
        if (!extension_loaded('imagick')) {
            return false;
        }
        $magickFormat = match (true) {
            $format instanceof WebpFormat => 'WEBP',
            $format instanceof AvifFormat => 'AVIF',
            default => null,
        };
        if ($magickFormat === null) {
            return false;
        }
        return !empty(Imagick::queryFormats($magickFormat));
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
        $image = new Imagick();
        // Imagick reports through exceptions; the handler only keeps the
        // E_WARNING of a refused rename out of the log (phpcs forbids `@`).
        set_error_handler(static fn (): bool => true);
        try {
            // Header only: type, width and height without decoding the pixels.
            $info = getimagesize($sourcePath);
            if ($info === false) {
                throw new EncoderException('Cannot read image: ' . $sourcePath);
            }
            $coder = self::CODERS[(int) $info[2]] ?? null;
            if ($coder === null) {
                throw new EncoderException('Not a JPEG or PNG image: ' . $sourcePath);
            }
            $this->assertWithinPixelBudget($sourcePath, (int) $info[0], (int) $info[1]);
            $this->limitResources();

            // The coder prefix makes ImageMagick decode the type the header
            // declares, never what the content or the name suggests (an SVG
            // or an MVG script named `.jpg` is refused above, not rendered).
            $image->readImage($coder . ':' . $sourcePath);
            $this->orientUpright($image);
            if ($maxWidth > 0 && $image->getImageWidth() > $maxWidth) {
                $image->resizeImage($maxWidth, 0, Imagick::FILTER_LANCZOS, 1);
            }
            $image->setImageFormat($format->getImagickFormat());
            $image->setImageCompressionQuality($quality);

            if ($format instanceof AvifFormat) {
                // AVIF speed/size knob -- 0 (slow/best) to 9 (fast/worst).
                // 6 is the documented balanced default in libavif.
                $image->setOption('heic:speed', '6');
            }

            $image->writeImage($tmpPath);

            if (!$this->mediaStorage->writeFromLocal($tmpPath, $targetPath)) {
                throw new EncoderException('Atomic rename failed: ' . $targetPath);
            }

            return true;
        } catch (ImagickException $e) {
            // Unreadable or truncated source, unwritable target: the same
            // diagnostic path as GD's "Cannot read image", logged as a
            // conversion warning by the Converter.
            throw new EncoderException(
                'Imagick failed for ' . $sourcePath . ': ' . $e->getMessage(),
                (int) $e->getCode(),
                $e
            );
        } finally {
            $image->clear();
            // Still on disk only when the rename did not happen: a failed
            // or partial write, a refused rename, or an exception in between.
            $this->mediaStorage->delete($tmpPath);
            restore_error_handler();
        }
    }

    /**
     * Bound the memory and the pixel cache of a decode. The `time`
     * resource is left alone: ImageMagick counts it from the start of the
     * process, so a limit would end the encodes of a long queue consumer.
     */
    private function limitResources(): void
    {
        Imagick::setResourceLimit(Imagick::RESOURCETYPE_MEMORY, self::MEMORY_LIMIT);
        $maxPixels = $this->config->getMaxPixels();
        if ($maxPixels > 0) {
            Imagick::setResourceLimit(Imagick::RESOURCETYPE_AREA, $maxPixels);
        }
    }

    /**
     * Turn the pixels by the EXIF `Orientation` of a camera photo and reset
     * the tag, so the companion is stored the way the photo is displayed.
     * The ICC profile is left on the image (nothing is stripped).
     */
    private function orientUpright(Imagick $image): void
    {
        if (method_exists($image, 'autoOrient')) {
            $image->autoOrient();
            $image->setImageOrientation(Imagick::ORIENTATION_TOPLEFT);
            return;
        }
        match ($image->getImageOrientation()) {
            Imagick::ORIENTATION_TOPRIGHT => $image->flopImage(),
            Imagick::ORIENTATION_BOTTOMRIGHT => $image->rotateImage('#000', 180),
            Imagick::ORIENTATION_BOTTOMLEFT => $image->flipImage(),
            Imagick::ORIENTATION_LEFTTOP => $image->transposeImage(),
            Imagick::ORIENTATION_RIGHTTOP => $image->rotateImage('#000', 90),
            Imagick::ORIENTATION_RIGHTBOTTOM => $image->transverseImage(),
            Imagick::ORIENTATION_LEFTBOTTOM => $image->rotateImage('#000', -90),
            default => true,
        };
        $image->setImageOrientation(Imagick::ORIENTATION_TOPLEFT);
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
