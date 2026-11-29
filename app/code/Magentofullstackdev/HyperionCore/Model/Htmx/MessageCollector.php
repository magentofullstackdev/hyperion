<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Htmx;

use Magento\Framework\Escaper;
use Magento\Framework\Message\ManagerInterface as MessageManagerInterface;
use Magento\Framework\Message\MessageInterface;
use Magento\Framework\View\Element\Message\InterpretationStrategyInterface;
use Psr\Log\LoggerInterface;

/**
 * Drains Magento's message manager into a single HTML string for an HTMX
 * fragment response.
 *
 * Two things the naive `getText()` loop used to get wrong:
 *
 *   1. Complex messages (`addComplexSuccessMessage('addCartSuccessMessage'
 *      | 'addCompareSuccessMessage' | 'addProductSuccessMessage' | ...)`)
 *      carry an empty text and only produce output through the renderer
 *      configured in each module's frontend di.xml. Running them through
 *      the same InterpretationStrategy the core messages block uses gives
 *      the exact wording (and links) Luma would show, already escaped.
 *
 *   2. Magento reports "You need to choose options for your item." and the
 *      other cart validation failures as NOTICE messages, not errors. For
 *      a toast they are failures all the same, so anything that is not a
 *      success counts as an error here.
 *
 * A plain message (no identifier) carries raw text: core's interpretation
 * returns it as is and leaves the escaping to the template. It is escaped
 * here, keeping only the inline tags core's own message templates allow
 * (`a`, `b`, `strong`, `i`, `em`, `u`, `span`, `div`), so the HTML this class
 * returns is always safe to print.
 *
 * @api
 * @since 0.9.0
 */
class MessageCollector
{
    private const FAILURE_TYPES = [
        MessageInterface::TYPE_ERROR,
        MessageInterface::TYPE_WARNING,
        MessageInterface::TYPE_NOTICE,
    ];

    /** Inline tags a plain message may keep, the list core's message templates allow. */
    private const ALLOWED_TAGS = ['a', 'b', 'strong', 'i', 'em', 'u', 'span', 'div'];

    public function __construct(
        private readonly MessageManagerInterface $messageManager,
        private readonly InterpretationStrategyInterface $interpretationStrategy,
        private readonly Escaper $escaper,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Pull and clear every queued message.
     *
     * @return array{html: string, has_error: bool} `html` is safe to print
     *         unescaped: a complex message is escaped by its renderer, a plain
     *         one here (inline tags of the allow list kept).
     */
    public function collect(): array
    {
        $parts = [];
        $hasError = false;

        foreach ($this->messageManager->getMessages(true)->getItems() as $message) {
            if (in_array($message->getType(), self::FAILURE_TYPES, true)) {
                $hasError = true;
            }

            $html = trim($this->interpret($message));
            if ($html !== '') {
                $parts[] = $html;
            }
        }

        return ['html' => implode(' ', $parts), 'has_error' => $hasError];
    }

    /**
     * Clear the queue and answer one failure of the caller's own, escaped.
     *
     * For a refusal decided before the action's own messages count (an
     * expired form key, for one): whatever the action queued is dropped, so it
     * neither joins the toast nor shows on the next page.
     *
     * @param string $text Plain text, escaped here.
     * @return array{html: string, has_error: bool}
     */
    public function collectFailure(string $text): array
    {
        $this->messageManager->getMessages(true);

        return ['html' => (string) $this->escaper->escapeHtml($text), 'has_error' => true];
    }

    /**
     * True when the queue holds at least one success message and no failure
     * (error, warning or notice). The queue is read without being cleared:
     * the messages stay in the session for the page the visitor goes to next.
     *
     * @return bool
     */
    public function hasOnlySuccess(): bool
    {
        $hasSuccess = false;
        foreach ($this->messageManager->getMessages(false)->getItems() as $message) {
            $type = $message->getType();
            if (in_array($type, self::FAILURE_TYPES, true)) {
                return false;
            }
            if ($type === MessageInterface::TYPE_SUCCESS) {
                $hasSuccess = true;
            }
        }

        return $hasSuccess;
    }

    private function interpret(MessageInterface $message): string
    {
        if ((string) $message->getIdentifier() === '') {
            return (string) $this->escaper->escapeHtml((string) $message->getText(), self::ALLOWED_TAGS);
        }
        try {
            return (string) $this->interpretationStrategy->interpret($message);
        } catch (\Throwable $e) {
            $this->logger->warning(
                'Hyperion MessageCollector: could not interpret message "' . $message->getIdentifier()
                . '" -- ' . $e->getMessage()
            );
            return (string) $this->escaper->escapeHtml((string) $message->getText());
        }
    }
}
