<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Model\Content;

use Psr\Log\LoggerInterface;

/**
 * Wraps each table of stored content in a scroll region the keyboard reaches:
 *
 *   <div class="hyperion-table-scroll" role="region" tabindex="0" aria-label="...">
 *
 * A table wider than a phone scrolls sideways inside the wrapper (the rule in
 * the theme's `_widgets.css`), and a scroll box without a focusable element
 * inside cannot be scrolled with the keyboard: the wrapper itself is the tab
 * stop. Its name is the text of the table's caption, or "Table" without one.
 *
 * The wrapper is spliced around the table's bytes, which stay exactly as
 * stored; nothing is parsed by libxml. A table inside another table is not
 * wrapped (its outer table is), and neither is a table that already sits
 * directly in such a wrapper, so a second pass over the same content (a CMS
 * block rendered inside a CMS page is filtered twice) changes nothing.
 *
 * A table the author marked as layout (`role="presentation"` or
 * `role="none"`) is not a table for assistive technology: it gets no region
 * and no tab stop, and a data table inside it is wrapped on its own.
 */
class TableScrollWrapper
{
    public const WRAPPER_CLASS = 'hyperion-table-scroll';

    /**
     * @param HtmlTokenizer $tokenizer
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly HtmlTokenizer $tokenizer,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The content with every outermost table wrapped.
     *
     * @param string $html
     * @return string
     */
    public function wrap(string $html): string
    {
        if (stripos($html, '<table') === false) {
            return $html;
        }
        $tokens = $this->tokenizer->tokenize($html);
        if ($tokens === null) {
            $this->logger->warning('Hyperion CMS tables: the content could not be scanned: ' . preg_last_error_msg());
            return $html;
        }

        $output = '';
        $copied = 0;
        $defaultLabel = null;
        $count = count($tokens);

        for ($i = 0; $i < $count; $i++) {
            if ($tokens[$i]['end'] || $tokens[$i]['name'] !== 'table') {
                continue;
            }
            $close = $this->closingTable($tokens, $i);
            if ($close === null) {
                // Never closed: everything after it is inside it.
                break;
            }
            if ($this->isLayoutTable($tokens[$i]['attrs'])) {
                // Its own rows are left alone; a table nested in it is looked at next.
                continue;
            }
            if (!$this->isWrapped($html, $tokens, $i)) {
                $start = $tokens[$i]['offset'];
                $end = $tokens[$close]['offset'] + $tokens[$close]['length'];
                $label = $this->captionText($html, $tokens, $i, $close);
                if ($label === '') {
                    $defaultLabel ??= (string) __('Table');
                    $label = $defaultLabel;
                }
                $output .= substr($html, $copied, $start - $copied)
                    . '<div class="' . self::WRAPPER_CLASS . '" role="region" tabindex="0" aria-label="'
                    . htmlspecialchars($label, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '">'
                    . substr($html, $start, $end - $start)
                    . '</div>';
                $copied = $end;
            }
            // Tables nested in this one stay as they are.
            $i = $close;
        }

        if ($copied === 0) {
            return $html;
        }

        return $output . substr($html, $copied);
    }

    /**
     * Index of the end tag that closes the table opened at $start, null when
     * it is never closed.
     *
     * @param list<array{end: bool, name: string, attrs: string, offset: int, length: int}> $tokens
     * @param int $start
     * @return int|null
     */
    private function closingTable(array $tokens, int $start): ?int
    {
        $depth = 0;
        $count = count($tokens);
        for ($i = $start; $i < $count; $i++) {
            if ($tokens[$i]['name'] !== 'table') {
                continue;
            }
            $depth += $tokens[$i]['end'] ? -1 : 1;
            if ($depth === 0) {
                return $i;
            }
        }

        return null;
    }

    /**
     * True when the table's role is `presentation` or `none` (the first token
     * of the role list, compared without case).
     *
     * @param string $attrs
     * @return bool
     */
    private function isLayoutTable(string $attrs): bool
    {
        $role = $this->tokenizer->attribute($attrs, 'role');
        if ($role === null) {
            return false;
        }
        $tokens = preg_split('~\s+~', strtolower(trim($role)));
        $first = $tokens === false ? '' : (string) ($tokens[0] ?? '');

        return $first === 'presentation' || $first === 'none';
    }

    /**
     * True when the tag right before the table, with nothing but white space
     * between them, is the start tag of a wrapper.
     *
     * @param string $html
     * @param list<array{end: bool, name: string, attrs: string, offset: int, length: int}> $tokens
     * @param int $index
     * @return bool
     */
    private function isWrapped(string $html, array $tokens, int $index): bool
    {
        if ($index === 0) {
            return false;
        }
        $previous = $tokens[$index - 1];
        if ($previous['end'] || $previous['name'] !== 'div') {
            return false;
        }
        $gapStart = $previous['offset'] + $previous['length'];
        if (trim(substr($html, $gapStart, $tokens[$index]['offset'] - $gapStart)) !== '') {
            return false;
        }
        $class = $this->tokenizer->attribute($previous['attrs'], 'class');

        return $class !== null
            && preg_match('~(?:^|\s)' . self::WRAPPER_CLASS . '(?:\s|$)~', $class) === 1;
    }

    /**
     * Plain text of the table's own caption (not one of a nested table),
     * white space collapsed; empty without a caption or text in it.
     *
     * @param string $html
     * @param list<array{end: bool, name: string, attrs: string, offset: int, length: int}> $tokens
     * @param int $open
     * @param int $close
     * @return string
     */
    private function captionText(string $html, array $tokens, int $open, int $close): string
    {
        $depth = 0;
        for ($i = $open + 1; $i < $close; $i++) {
            $token = $tokens[$i];
            if ($token['name'] === 'table') {
                $depth += $token['end'] ? -1 : 1;
                continue;
            }
            if ($depth !== 0 || $token['end'] || $token['name'] !== 'caption') {
                continue;
            }
            for ($j = $i + 1; $j < $close; $j++) {
                if ($tokens[$j]['end'] && $tokens[$j]['name'] === 'caption') {
                    $from = $token['offset'] + $token['length'];
                    $text = html_entity_decode(
                        strip_tags(substr($html, $from, $tokens[$j]['offset'] - $from)),
                        ENT_QUOTES | ENT_HTML5,
                        'UTF-8'
                    );
                    $collapsed = preg_replace('~[\s\x{00A0}]+~u', ' ', $text);

                    return trim($collapsed ?? $text);
                }
            }

            return '';
        }

        return '';
    }
}
