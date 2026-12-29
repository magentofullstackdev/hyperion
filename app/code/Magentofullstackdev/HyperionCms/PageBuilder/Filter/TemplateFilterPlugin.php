<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\PageBuilder\Filter;

use Magentofullstackdev\HyperionCms\Model\Content\HtmlTokenizer;
use Magentofullstackdev\HyperionCms\Model\Content\TableScrollWrapper;
use Magentofullstackdev\HyperionCms\Model\Content\VideoBackgroundLabels;
use Magentofullstackdev\HyperionCms\PageBuilder\ContentTypePool;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use Magento\Cms\Model\Template\Filter as CmsTemplateFilter;
use Magento\Framework\Filter\Template as FrameworkTemplateFilter;
use Psr\Log\LoggerInterface;

/**
 * Rewrites PageBuilder content types to Hyperion elements after the template
 * filter ran. It only acts on storefront requests rendered by one of the
 * enabled themes (the Hyperion theme and its children by default): any other
 * theme, the admin, emails rendered outside the storefront and the web API
 * keep PageBuilder's own markup. The theme check is
 * Magentofullstackdev\HyperionCore\Model\Design\ThemeScope, asked with this
 * plugin's own `enabledThemes` list.
 *
 * On the same requests it also prepares stored content for the storefront:
 * the names of the pause and play button go on every element with a video
 * background (VideoBackgroundLabels), and each table of the content the CMS
 * filter renders (CMS pages and blocks, PageBuilder content) gets a scroll
 * region the keyboard reaches (TableScrollWrapper). A product or category
 * description passes this filter only when it holds a directive or
 * PageBuilder markup (core's Catalog Output helper asks the template
 * processor only then): a description of plain HTML keeps its tables as
 * stored. The tables of an email body are left alone: emails render through
 * their own filter, not the CMS one.
 *
 * @internal The class is not public; its `enabledThemes` argument is (see the constructor).
 */
class TemplateFilterPlugin
{
    /**
     * Attribute that marks an element this plugin already rewrote.
     */
    private const MARKER = 'data-hyperion-pb';

    /**
     * Attribute of the empty element parsed after a segment, see renderSegment().
     */
    private const SENTINEL = 'data-hyperion-pb-end';

    private const CONTENT_TYPE_PATTERN = '~(?:^|\s)data-content-type\s*=\s*'
        . '(?|"([^"]*)"|\'([^\']*)\'|([^\s"\'=<>`]+))~i';

    private const MARKER_PATTERN = '~(?:^|\s)data-hyperion-pb(?=[\s=/]|$)~i';

    /**
     * The first start tag of a renderer's output, split before its closing `>` or `/>`.
     */
    private const FIRST_TAG_PATTERN = '~^(\s*<[a-zA-Z][a-zA-Z0-9:-]*'
        . '(?:[^>"\'/]|"[^"]*"|\'[^\']*\'|/(?!>))*?)(\s*/?>)~';

    private const VOID_ELEMENTS = [
        'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr',
    ];

    /**
     * @api
     * @param ContentTypePool $pool
     * @param LoggerInterface $logger
     * @param ThemeScope $themeScope
     * @param HtmlTokenizer $tokenizer
     * @param TableScrollWrapper $tables
     * @param VideoBackgroundLabels $videoLabels
     * @param string[] $enabledThemes theme paths (Vendor/theme) whose rendering may be rewritten
     */
    public function __construct(
        private readonly ContentTypePool $pool,
        private readonly LoggerInterface $logger,
        private readonly ThemeScope $themeScope,
        private readonly HtmlTokenizer $tokenizer,
        private readonly TableScrollWrapper $tables,
        private readonly VideoBackgroundLabels $videoLabels,
        private readonly array $enabledThemes = [ThemeScope::HYPERION_THEME]
    ) {
    }

    /**
     * @param FrameworkTemplateFilter $subject
     * @param string $result
     * @return string
     */
    public function afterFilter(FrameworkTemplateFilter $subject, $result): string
    {
        $result = (string) $result;
        $hasContentTypes = str_contains($result, 'data-content-type=');
        $hasTables = $subject instanceof CmsTemplateFilter && stripos($result, '<table') !== false;

        if (!$hasContentTypes && !$hasTables) {
            return $result;
        }

        try {
            if (!$this->isEnabledForCurrentDesign()) {
                return $result;
            }
            if ($hasContentTypes) {
                $result = $this->videoLabels->label($this->processHtml($result));
            }
            if ($hasTables) {
                $result = $this->tables->wrap($result);
            }
            return $result;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion PageBuilder TemplateFilterPlugin failed: ' . $e->getMessage());
            return $result;
        }
    }

    /**
     * True on a frontend request whose active theme, or one of its parents,
     * is in the enabled list.
     *
     * @return bool
     */
    private function isEnabledForCurrentDesign(): bool
    {
        return $this->themeScope->matchesCurrentTheme($this->enabledThemes);
    }

    /**
     * Rewrites the handled content types by splicing each renderer's output
     * into the original string: everything outside a rewritten element keeps
     * its bytes. The content is never round-tripped through the HTML parser as
     * a whole (libxml's HTML 4 parser does not know `<source>` as a void
     * element and would nest the next sibling inside it, and it reformats
     * entities and attributes). A rewritten element carries MARKER and is left
     * alone, with its subtree, on a later pass (a CMS block inside a CMS page
     * is filtered twice). An element its renderer leaves as it was is scanned
     * inside, so a handled element nested in it is still rewritten.
     *
     * @param string $html
     * @return string
     */
    private function processHtml(string $html): string
    {
        $tokens = $this->tokenize($html);
        if ($tokens === null) {
            return $html;
        }

        $output = '';
        $copied = 0;
        $count = count($tokens);

        for ($i = 0; $i < $count; $i++) {
            $token = $tokens[$i];
            if ($token['end']) {
                continue;
            }
            $poolKey = $this->contentType($token['attrs']);
            if ($poolKey === null) {
                continue;
            }
            $isRewritten = preg_match(self::MARKER_PATTERN, $token['attrs']) === 1;
            if (!$isRewritten && !$this->pool->has($poolKey)) {
                continue;
            }

            $last = $this->findClosingToken($tokens, $i);
            if ($last === null) {
                continue;
            }
            $segmentEnd = $tokens[$last]['offset'] + $tokens[$last]['length'];

            if (!$isRewritten) {
                $segment = substr($html, $token['offset'], $segmentEnd - $token['offset']);
                $rendered = $this->renderSegment($segment, $poolKey);
                if ($rendered === null) {
                    // Left as it was: a handled element inside it still gets its turn.
                    continue;
                }
                $output .= substr($html, $copied, $token['offset'] - $copied) . $rendered;
                $copied = $segmentEnd;
            }
            // Descendants belong to the element's renderer (the slides of a
            // slider), or to the earlier pass that rewrote it.
            $i = $last;
        }

        if ($copied === 0) {
            return $html;
        }

        return $output . substr($html, $copied);
    }

    /**
     * Start and end tags of the markup in source order, with their byte
     * offsets (HtmlTokenizer); null, logged, when the content cannot be scanned.
     *
     * @param string $html
     * @return list<array{end: bool, name: string, attrs: string, offset: int, length: int}>|null
     */
    private function tokenize(string $html): ?array
    {
        $tokens = $this->tokenizer->tokenize($html);
        if ($tokens === null) {
            $this->logger->warning(
                'Hyperion PageBuilder TemplateFilterPlugin could not scan the content: ' . preg_last_error_msg()
            );
        }

        return $tokens;
    }

    /**
     * Value of the start tag's `data-content-type` attribute, null without one.
     *
     * @param string $attrs
     * @return string|null
     */
    private function contentType(string $attrs): ?string
    {
        if (preg_match(self::CONTENT_TYPE_PATTERN, $attrs, $match) !== 1) {
            return null;
        }
        return $match[1] === '' ? null : $match[1];
    }

    /**
     * Index of the token that closes the element opened at $start: the start
     * token itself for a void element, null when the element is never closed.
     *
     * @param list<array{end: bool, name: string, attrs: string, offset: int, length: int}> $tokens
     * @param int $start
     * @return int|null
     */
    private function findClosingToken(array $tokens, int $start): ?int
    {
        $name = $tokens[$start]['name'];
        if (in_array($name, self::VOID_ELEMENTS, true)) {
            return $start;
        }

        $depth = 1;
        $count = count($tokens);
        for ($i = $start + 1; $i < $count; $i++) {
            if ($tokens[$i]['name'] !== $name) {
                continue;
            }
            // HTML ignores the slash of a self-closing non-void tag: it opens the element.
            $depth += $tokens[$i]['end'] ? -1 : 1;
            if ($depth === 0) {
                return $i;
            }
        }

        return null;
    }

    /**
     * Renders one handled element given as its source markup. Null when the
     * markup does not parse to that element alone (malformed markup the parser
     * closed early, so part of the segment would land beside it) or the
     * renderer left it as it was (a failed renderer answers the element's own
     * HTML): the original bytes stay then.
     *
     * @param string $segment
     * @param string $poolKey
     * @return string|null
     */
    private function renderSegment(string $segment, string $poolKey): ?string
    {
        $doc = new \DOMDocument('1.0', 'UTF-8');
        // The encoding declaration tells libxml the payload is UTF-8 (it
        // assumes ISO-8859-1 otherwise); LIBXML_HTML_NOIMPLIED keeps the
        // parser from adding <html><body> around the wrapper. libxml up to
        // 2.13 keeps the declaration as a processing instruction, 2.14 and
        // later (the HTML5 tokenizer) as a comment. The empty element after
        // the segment is a sentinel: a segment that closes the wrapper early
        // leaves it outside the wrapper, whatever the parser does with the
        // rest (2.14 and later drop text that follows the root element).
        $loaded = $this->withLibxmlErrorsCollected(
            static fn (): bool => $doc->loadHTML(
                '<?xml encoding="UTF-8"><div>' . $segment . '<i ' . self::SENTINEL . '></i></div>',
                LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | LIBXML_NOERROR | LIBXML_NOWARNING
            )
        );
        $wrapper = $loaded ? $doc->getElementsByTagName('div')->item(0) : null;
        if ($wrapper === null || $this->elementChildren($doc, true) !== [$wrapper]) {
            return null;
        }
        $children = $this->elementChildren($wrapper, false);
        if ($children === null || count($children) !== 2) {
            return null;
        }
        [$element, $sentinel] = $children;

        if ($sentinel->localName !== 'i'
            || !$sentinel->hasAttribute(self::SENTINEL)
            || $sentinel->hasChildNodes()
            || $element->hasAttribute(self::SENTINEL)
            || $element->getAttribute('data-content-type') !== $poolKey
        ) {
            return null;
        }

        $original = $doc->saveHTML($element);
        $rendered = $this->pool->render($poolKey, $element);

        if (trim($rendered) === '' || $rendered === $original) {
            return null;
        }

        $marked = preg_replace(self::FIRST_TAG_PATTERN, '$1 ' . self::MARKER . '="1"$2', $rendered, 1, $replaced);

        return $marked !== null && $replaced === 1 ? $marked : $rendered;
    }

    /**
     * The element children of the node in order, null when the node holds
     * any other content beside them (text that is not whitespace, a
     * comment). When allowed, the encoding declaration is ignored as the
     * first child (the document level): a processing instruction, or the
     * comment newer parsers make of it.
     *
     * @param \DOMNode $parent
     * @param bool $allowDeclaration
     * @return list<\DOMElement>|null
     */
    private function elementChildren(\DOMNode $parent, bool $allowDeclaration): ?array
    {
        $elements = [];
        foreach ($parent->childNodes as $child) {
            if ($child instanceof \DOMElement) {
                $elements[] = $child;
            } elseif ($child instanceof \DOMText && !$child instanceof \DOMCdataSection) {
                if (trim($child->data) !== '') {
                    return null;
                }
            } elseif (!$allowDeclaration || $child !== $parent->firstChild || !$this->isDeclaration($child)) {
                return null;
            }
        }

        return $elements;
    }

    /**
     * True for the node the parser makes of the `<?xml encoding="UTF-8">`
     * prefix: a processing instruction named `xml`, or a comment that starts
     * with `?xml`.
     *
     * @param \DOMNode $node
     * @return bool
     */
    private function isDeclaration(\DOMNode $node): bool
    {
        if ($node instanceof \DOMProcessingInstruction) {
            return $node->target === 'xml';
        }

        return $node instanceof \DOMComment && str_starts_with($node->data, '?xml');
    }

    /**
     * Run a libxml-backed DOM operation with parser diagnostics routed to
     * libxml's internal error buffer instead of PHP warnings, so malformed
     * CMS markup degrades to the unprocessed HTML instead of raising.
     *
     * @param callable(): bool $operation
     * @return bool
     */
    private function withLibxmlErrorsCollected(callable $operation): bool
    {
        $previous = libxml_use_internal_errors(true);
        try {
            return $operation();
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previous);
        }
    }
}
