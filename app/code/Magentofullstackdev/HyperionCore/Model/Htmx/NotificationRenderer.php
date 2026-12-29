<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Htmx;

use Magento\Framework\Escaper;

/**
 * Renders the `#hyperion-notification` toast element that every HTMX
 * action response swaps over the page's persistent placeholder
 * (`hx-target="#hyperion-notification" hx-swap="outerHTML"`).
 *
 * The element is the visible toast only, never a live region: it carries no
 * `role` and no `aria-live`, because an element swapped in together with its
 * text is not announced reliably. The page announces the toast through its
 * persistent regions (`#hyperion-announce-polite`, `#hyperion-announce-assertive`,
 * printed by `Magento_Theme::html/notifications.phtml`), and `data-tone`
 * carries the politeness: `error` is announced assertively, every other tone
 * politely.
 *
 * Tones map 1:1 to the `[data-tone]` rules in the theme's
 * `_components.css`: success, error, warning, info (the TONE_* constants of
 * NotificationRendererInterface, the public contract).
 *
 * An optional action (`label`, `url`) is printed after the message as a real
 * link, `<a data-hyperion-notification-action href>`; the toast then stays
 * on screen for 6 s whatever its tone.
 *
 * @internal Type-hint NotificationRendererInterface.
 * @since 0.9.0
 */
class NotificationRenderer implements NotificationRendererInterface
{
    private const AUTO_CLOSE_MS = 8000;
    private const AUTO_CLOSE_SUCCESS_MS = 3500;
    private const AUTO_CLOSE_ACTION_MS = 6000;
    private const TONES = [self::TONE_SUCCESS, self::TONE_ERROR, self::TONE_WARNING, self::TONE_INFO];

    public function __construct(
        private readonly Escaper $escaper
    ) {
    }

    /**
     * @param string $html Message body, already escaped (see MessageCollector).
     * @param string $tone One of the TONE_* constants.
     * @param bool $oob Emit `hx-swap-oob="outerHTML"` so the toast can ride
     *                  along a response whose main swap targets something
     *                  else (cart body, coupon form, ...).
     * @param array{label: string, url: string}|null $action Link printed inside the toast.
     * @return string
     */
    public function render(
        string $html,
        string $tone = self::TONE_SUCCESS,
        bool $oob = false,
        ?array $action = null
    ): string {
        if (trim($html) === '') {
            return $this->renderPlaceholder($oob);
        }

        if (!in_array($tone, self::TONES, true)) {
            $tone = self::TONE_SUCCESS;
        }
        $actionHtml = $this->renderAction($action);
        if ($actionHtml !== '') {
            $autoClose = self::AUTO_CLOSE_ACTION_MS;
        } else {
            $autoClose = $tone === self::TONE_SUCCESS ? self::AUTO_CLOSE_SUCCESS_MS : self::AUTO_CLOSE_MS;
        }

        return sprintf(
            '<hyperion-notification id="hyperion-notification" data-hyperion-notification%s'
            . ' data-tone="%s" auto-close="%d" close-label="%s">'
            . '<p class="font-medium">%s</p>%s</hyperion-notification>',
            $oob ? ' hx-swap-oob="outerHTML"' : '',
            $tone,
            $autoClose,
            $this->escaper->escapeHtmlAttr((string) __('Dismiss notification')),
            $html,
            $actionHtml
        );
    }

    /**
     * Hidden placeholder: keeps the swap target on the page when there is
     * nothing to say, so the next HTMX request can still find it. Like the
     * toast it is no live region.
     *
     * @param bool $oob
     * @return string
     */
    public function renderPlaceholder(bool $oob = false): string
    {
        return '<hyperion-notification id="hyperion-notification" data-hyperion-notification'
            . ($oob ? ' hx-swap-oob="outerHTML"' : '')
            . ' auto-close="0" hidden></hyperion-notification>';
    }

    /**
     * The action link, empty when the action has no label or no URL.
     *
     * @param array<string, mixed>|null $action
     * @return string
     */
    private function renderAction(?array $action): string
    {
        $label = trim((string) ($action['label'] ?? ''));
        $url = trim((string) ($action['url'] ?? ''));
        if ($label === '' || $url === '') {
            return '';
        }

        return sprintf(
            '<a data-hyperion-notification-action href="%s">%s</a>',
            $this->escaper->escapeUrl($url),
            $this->escaper->escapeHtml($label)
        );
    }
}
