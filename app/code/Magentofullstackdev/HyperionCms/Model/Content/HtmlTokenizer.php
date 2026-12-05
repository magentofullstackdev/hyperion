<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Model\Content;

/**
 * Start and end tags of stored content in source order, with their byte
 * offsets, found without an HTML parser. The storefront rewrites of CMS and
 * PageBuilder content splice their changes into the stored string at these
 * offsets, so every byte outside a changed tag stays as the merchant saved it
 * (libxml's HTML parser reformats entities and attributes, and its versions
 * do not serialize alike).
 *
 * Comments and the bodies of raw text elements (script, style, textarea,
 * title) are skipped whole, so a tag-like string inside them is never taken
 * for markup; quoted attribute values may contain `>`.
 */
class HtmlTokenizer
{
    private const TOKEN_PATTERN = '~<!--.*?(?:-->|\z)'
        . '|<(script|style|textarea|title)\b(?:[^>"\']|"[^"]*"|\'[^\']*\')*>.*?</\1\s*>'
        . '|<(?<slash>/?)(?<name>[a-zA-Z][a-zA-Z0-9:-]*)(?<attrs>(?:[^>"\']|"[^"]*"|\'[^\']*\')*)>~si';

    /**
     * The tags of the markup; null when the pattern engine gave up (a
     * backtracking or memory limit), the caller then keeps the content as it is.
     *
     * @param string $html
     * @return list<array{end: bool, name: string, attrs: string, offset: int, length: int}>|null
     */
    public function tokenize(string $html): ?array
    {
        $matched = preg_match_all(
            self::TOKEN_PATTERN,
            $html,
            $matches,
            PREG_SET_ORDER | PREG_OFFSET_CAPTURE | PREG_UNMATCHED_AS_NULL
        );
        if ($matched === false) {
            return null;
        }

        $tokens = [];
        foreach ($matches as $match) {
            if (!isset($match['name'][0])) {
                continue;
            }
            $tokens[] = [
                'end' => $match['slash'][0] === '/',
                'name' => strtolower($match['name'][0]),
                'attrs' => (string) $match['attrs'][0],
                'offset' => (int) $match[0][1],
                'length' => strlen($match[0][0]),
            ];
        }

        return $tokens;
    }

    /**
     * Value of an attribute in the attribute part of a start tag (entities
     * left as written), null when the tag does not carry it.
     *
     * @param string $attrs
     * @param string $name lower case attribute name
     * @return string|null
     */
    public function attribute(string $attrs, string $name): ?string
    {
        $pattern = '~(?:^|\s)' . preg_quote($name, '~')
            . '(?:\s*=\s*(?|"([^"]*)"|\'([^\']*)\'|([^\s"\'=<>`]+))|(?=[\s/]|$))~i';
        if (preg_match($pattern, $attrs, $match) !== 1) {
            return null;
        }

        return $match[1] ?? '';
    }
}
