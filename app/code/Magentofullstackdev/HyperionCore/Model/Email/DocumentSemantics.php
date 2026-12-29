<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Email;

/**
 * Adds the document language and the presentation role of layout tables to a
 * rendered HTML email.
 *
 * - `lang`: the first `<html>` start tag gets `lang="<language>"` when it has
 *   no `lang` attribute. A fragment without `<html>` gets nothing.
 * - `role="presentation"`: a `<table>` start tag without a `role` attribute
 *   gets it when the table is a layout table: one of its classes is listed in
 *   `layoutTableClasses`, or it has no class attribute and its first row (the
 *   next start tag, a `<tbody>` aside) carries a class listed in
 *   `layoutRowClasses`. Any other table, the data tables among them, is left
 *   as it is.
 *
 * The email is read as a sequence of tokens and only the two attributes are
 * inserted, right after the tag name: every other byte of the email stays as
 * it was. The email is never parsed into a tree (an HTML parser would rewrite
 * entities, quotes and the nesting of the markup). Every start tag is read
 * whole, its attributes included, so markup written inside an attribute value
 * is never taken for a tag. Comments (Outlook conditional blocks included),
 * CDATA sections and the content of the raw text elements (`<script>`,
 * `<style>`, `<title>`, `<textarea>`, `<xmp>`, `<iframe>`, `<noembed>`,
 * `<noframes>`) are skipped, an unterminated one up to the end of the email.
 *
 * @internal The class is not public; its `layoutTableClasses` and `layoutRowClasses` arguments are
 *   (see the constructor).
 */
class DocumentSemantics
{
    /**
     * Attribute list of a start tag. A value in quotes is read whole after its `=`, so a `>` or a `<` inside it
     * neither ends the tag nor starts another one; a quote anywhere else is an ordinary character, as for a browser.
     */
    private const ATTRIBUTES = '(?:[^>=]++|=\s*+(?:"[^"]*+"|\'[^\']*+\')|=)*+';

    /**
     * Tokens of the email. A comment, a CDATA section, a raw text element with its content and any start tag
     * other than `html` and `table` are consumed and skipped inside the engine (`(*SKIP)(*FAIL)`: the scan goes
     * on after them and the callback never runs for them); an `html` or `table` start tag is the only match
     * (group 2: the name, group 3: the attributes). A body is read up to its first terminator, or to the end of
     * the email when it has none, with possessive loops: the share of `pcre.backtrack_limit` a token uses does
     * not grow with its length. A start tag left open up to the end of the email (an `html` or `table` one
     * included) is skipped whole, so the scan does not read the rest of the email again from every `<` in it.
     */
    private const TOKENS = '~(?:<!--[^-]*+(?:-(?!->)[^-]*+)*+(?:-->|\z)'
        . '|<!\[CDATA\[[^\]]*+(?:\](?!\]>)[^\]]*+)*+(?:\]\]>|\z)'
        . '|<(script|style|title|textarea|xmp|iframe|noembed|noframes)(?=[\s/>])' . self::ATTRIBUTES . '>'
        . '[^<]*+(?:<(?!/\1\s*>)[^<]*+)*+(?:</\1\s*>|\z))(*SKIP)(*FAIL)'
        . '|<(html|table)(?=[\s/>])(' . self::ATTRIBUTES . ')>'
        . '|<[a-z]' . self::ATTRIBUTES . '(?:>|\z)(*SKIP)(*FAIL)~is';

    /** First row of a table: optional whitespace and `<tbody>`, then a `<tr>` start tag (group 1: its attributes). */
    private const FIRST_ROW = '~\G\s*(?:<tbody(?=[\s/>])' . self::ATTRIBUTES . '>\s*)?<tr(?=[\s/>])('
        . self::ATTRIBUTES . ')>~i';

    /** One attribute: name (group 1) and its double quoted, single quoted or unquoted value (groups 2 to 4). */
    private const ATTRIBUTE = '~([^\s"\'>/=]+)(?:\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s"\'=<>`]+)))?~';

    /** @var array<string, true> */
    private readonly array $tableClasses;

    /** @var array<string, true> */
    private readonly array $rowClasses;

    /**
     * @api
     * @param array<string|int, string> $layoutTableClasses classes that make a table a layout table
     * @param array<string|int, string> $layoutRowClasses classes of a first row that make a table without class a layout table
     */
    public function __construct(array $layoutTableClasses = [], array $layoutRowClasses = [])
    {
        $this->tableClasses = array_fill_keys(array_map('strval', array_values($layoutTableClasses)), true);
        $this->rowClasses = array_fill_keys(array_map('strval', array_values($layoutRowClasses)), true);
    }

    /**
     * @param string $html the rendered email
     * @param string $language language subtag for the root's `lang` (empty: no `lang` is added)
     * @return string
     * @throws \RuntimeException when the email cannot be scanned (the caller keeps the original)
     */
    public function apply(string $html, string $language): string
    {
        $rootSeen = false;
        $result = preg_replace_callback(
            self::TOKENS,
            function (array $match) use ($html, $language, &$rootSeen): string {
                $token = $match[0][0];
                $tag = $match[2][0] ?? '';
                if ($tag === '') {
                    return $token;
                }
                $name = substr($token, 0, strlen($tag) + 1);
                $attributes = $this->attributes($match[3][0]);
                if (strcasecmp($tag, 'html') === 0) {
                    if ($rootSeen) {
                        return $token;
                    }
                    $rootSeen = true;
                    if ($language === '' || isset($attributes['lang'])) {
                        return $token;
                    }

                    return $name . ' lang="' . htmlspecialchars($language, ENT_QUOTES) . '"' . substr($token, strlen($name));
                }
                // The offset is an int already (PREG_OFFSET_CAPTURE); the cast is for static analysis, which
                // does not read the flags of a pattern that holds backtracking verbs.
                $end = (int) $match[0][1] + strlen($token);
                if (isset($attributes['role']) || !$this->isLayoutTable($attributes, $html, $end)) {
                    return $token;
                }

                return $name . ' role="presentation"' . substr($token, strlen($name));
            },
            $html,
            -1,
            $count,
            PREG_OFFSET_CAPTURE
        );
        if ($result === null) {
            throw new \RuntimeException('the email could not be scanned: ' . preg_last_error_msg());
        }

        return $result;
    }

    /**
     * @param array<string, string> $attributes attributes of the table start tag
     * @param string $html the whole email
     * @param int $end offset right after the table start tag
     * @return bool
     */
    private function isLayoutTable(array $attributes, string $html, int $end): bool
    {
        if (isset($attributes['class'])) {
            return $this->hasClassOf($attributes['class'], $this->tableClasses);
        }
        if ($this->rowClasses === [] || preg_match(self::FIRST_ROW, $html, $row, 0, $end) !== 1) {
            return false;
        }
        $rowAttributes = $this->attributes($row[1]);

        return isset($rowAttributes['class']) && $this->hasClassOf($rowAttributes['class'], $this->rowClasses);
    }

    /**
     * @param string $classAttribute value of a class attribute
     * @param array<string, true> $classes
     * @return bool
     */
    private function hasClassOf(string $classAttribute, array $classes): bool
    {
        $tokens = preg_split('/[\t\n\f\r ]+/', html_entity_decode($classAttribute, ENT_QUOTES | ENT_HTML5), -1, PREG_SPLIT_NO_EMPTY);
        foreach ($tokens ?: [] as $class) {
            if (isset($classes[$class])) {
                return true;
            }
        }

        return false;
    }

    /**
     * Attributes of a start tag by lowercase name; the first of a repeated name wins, as in a browser.
     *
     * @param string $source attribute list of a start tag
     * @return array<string, string>
     * @throws \RuntimeException when the attributes cannot be read (read as none, a `role` would be lost)
     */
    private function attributes(string $source): array
    {
        $attributes = [];
        if (preg_match_all(self::ATTRIBUTE, $source, $matches, PREG_SET_ORDER) === false) {
            throw new \RuntimeException('the attributes of a start tag could not be read: ' . preg_last_error_msg());
        }
        foreach ($matches as $match) {
            $name = strtolower($match[1]);
            if (!isset($attributes[$name])) {
                $attributes[$name] = ($match[2] ?? '') . ($match[3] ?? '') . ($match[4] ?? '');
            }
        }

        return $attributes;
    }
}
