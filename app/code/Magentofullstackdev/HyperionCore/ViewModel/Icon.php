<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\ViewModel;

use Magento\Framework\Escaper;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magentofullstackdev\HyperionCore\Block\AssetManifest;
use Psr\Log\LoggerInterface;

/**
 * Prints an icon of the build's SVG sprite as `<svg><use href="#hi-<name>"/></svg>`.
 *
 * The sprite is inlined once per page (`AssetManifest::getInlineAsset('icons')`),
 * so a fragment-only reference resolves in the light DOM of the document,
 * including fragments swapped into it. Markup rendered into a shadow root does
 * not see the sprite and keeps its own inline SVG.
 *
 * The view model never adds a CSS class: classes come from the calling
 * template as literal strings, where the Tailwind scanner sees them.
 *
 * @api
 * @since 0.9.0
 */
class Icon implements ArgumentInterface
{
    private const NAME_PATTERN = '/^[a-z0-9]+(?:-[a-z0-9]+)*$/';
    private const ATTRIBUTE_NAME_PATTERN = '/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/';
    private const SYMBOL_PREFIX = 'hi-';

    /** Attributes the view model writes itself: a caller can never set them. */
    private const RESERVED_ATTRIBUTES = ['class', 'role', 'aria-hidden', 'focusable', 'href', 'style'];

    /** @var array<string, true> icon names and attribute names already logged in this request */
    private array $logged = [];

    /** @var array<string, true>|null known icon names */
    private ?array $symbols = null;

    public function __construct(
        private readonly AssetManifest $assetManifest,
        private readonly Escaper $escaper,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Whether the sprite holds an icon of that name.
     *
     * @api
     * @since 0.9.0
     */
    public function has(string $name): bool
    {
        return preg_match(self::NAME_PATTERN, $name) === 1 && isset($this->symbols()[$name]);
    }

    /**
     * The icon markup, or an empty string (logged once per name and request)
     * for a name the sprite does not hold.
     *
     * Without `aria-label` / `aria-labelledby` the icon is decorative and
     * carries `aria-hidden="true"`; with one of them it is `role="img"`.
     * Attribute names outside lower-case letters, digits and hyphens, event
     * handlers (`on*`) and the attributes the view model writes itself are
     * dropped and logged; values are entity-escaped for a double-quoted HTML
     * attribute (`htmlspecialchars`, so spaces stay readable). `null` and
     * `false` values are skipped, `true` prints an empty value.
     *
     * @param array<string, scalar|null> $attributes extra attributes of the `<svg>`
     *
     * @api
     * @since 0.9.0
     */
    public function render(string $name, string $class = 'w-5 h-5', array $attributes = []): string
    {
        if (!$this->has($name)) {
            $this->logOnce('icon:' . $name, 'Hyperion icon is not in the sprite; nothing rendered.', ['icon' => $name]);
            return '';
        }

        $labeled = $this->isFilled($attributes['aria-label'] ?? null)
            || $this->isFilled($attributes['aria-labelledby'] ?? null);

        $html = '<svg';
        if ($class !== '') {
            $html .= ' class="' . $this->escaper->escapeHtmlAttr($class, false) . '"';
        }
        $html .= $labeled ? ' role="img" focusable="false"' : ' aria-hidden="true" focusable="false"';
        $html .= $this->renderAttributes($name, $attributes);

        return $html . '><use href="#' . self::SYMBOL_PREFIX . $name . '"/></svg>';
    }

    /**
     * @param array<mixed> $attributes
     */
    private function renderAttributes(string $icon, array $attributes): string
    {
        $html = '';
        foreach ($attributes as $attribute => $value) {
            $attribute = (string) $attribute;
            if (preg_match(self::ATTRIBUTE_NAME_PATTERN, $attribute) !== 1
                || str_starts_with($attribute, 'on')
                || in_array($attribute, self::RESERVED_ATTRIBUTES, true)
            ) {
                $this->logOnce(
                    'attribute:' . $attribute,
                    'Hyperion icon attribute refused; dropped.',
                    ['icon' => $icon, 'attribute' => $attribute]
                );
                continue;
            }
            if ($value === null || $value === false || !is_scalar($value)) {
                continue;
            }
            $value = $value === true ? '' : (string) $value;
            $html .= ' ' . $attribute . '="' . $this->escaper->escapeHtmlAttr($value, false) . '"';
        }

        return $html;
    }

    /**
     * @param mixed $value
     */
    private function isFilled($value): bool
    {
        return is_scalar($value) && !is_bool($value) && trim((string) $value) !== '';
    }

    /**
     * @return array<string, true>
     */
    private function symbols(): array
    {
        if ($this->symbols === null) {
            $this->symbols = array_fill_keys($this->assetManifest->getIconSymbols(), true);
        }

        return $this->symbols;
    }

    /**
     * @param array<string, string> $context
     */
    private function logOnce(string $key, string $message, array $context): void
    {
        if (isset($this->logged[$key])) {
            return;
        }
        $this->logged[$key] = true;
        $this->logger->warning($message, $context);
    }
}
