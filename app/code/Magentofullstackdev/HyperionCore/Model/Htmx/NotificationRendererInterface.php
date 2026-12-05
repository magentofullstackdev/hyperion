<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Htmx;

/**
 * Renders the `#hyperion-notification` toast that htmx action responses swap
 * over the page's single placeholder (`hx-target="#hyperion-notification"
 * hx-swap="outerHTML"`), or carry out of band.
 *
 * The element is the visible toast, never a live region: it carries no `role`
 * and no `aria-live`. The page announces it through its persistent regions
 * (`#hyperion-announce-polite`, `#hyperion-announce-assertive`), and `data-tone`
 * carries the politeness: `error` is announced assertively, every other tone
 * politely.
 *
 * Tones map to the `[data-tone]` rules of the theme: success, error, warning, info.
 *
 * @api
 * @since 0.9.0
 */
interface NotificationRendererInterface
{
    public const TONE_SUCCESS = 'success';
    public const TONE_ERROR = 'error';
    public const TONE_WARNING = 'warning';
    public const TONE_INFO = 'info';

    /**
     * The toast; the hidden placeholder when the message is empty.
     *
     * @param string $html Message body, already escaped (see MessageCollector).
     * @param string $tone One of the TONE_* constants; an unknown tone reads as success.
     *                     Printed as `data-tone`, which also tells the page how to announce it.
     * @param bool $oob Emit `hx-swap-oob="outerHTML"` so the toast can ride along a
     *                  response whose main swap targets something else.
     * @param array{label: string, url: string}|null $action A link printed inside the toast
     *        (`<a data-hyperion-notification-action href>`), for example "View cart"; ignored
     *        when the label or the URL is empty. A toast with an action stays longer on screen.
     * @return string
     */
    public function render(
        string $html,
        string $tone = self::TONE_SUCCESS,
        bool $oob = false,
        ?array $action = null
    ): string;

    /**
     * Hidden placeholder: keeps the swap target on the page when there is nothing to say.
     * Like the toast, it is no live region.
     *
     * @param bool $oob
     * @return string
     */
    public function renderPlaceholder(bool $oob = false): string;
}
