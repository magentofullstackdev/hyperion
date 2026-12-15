// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { CaptchaElement } from '@magentofullstackdev/hyperion-shared/captcha';

/**
 * Magento's built-in image CAPTCHA on the storefront (login, registration,
 * contact, coupon and every other form core protects): the image, the answer
 * input and a Reload button that asks core's `captcha/refresh` action for a
 * new image. The behavior lives in the shared base class
 * (`@magentofullstackdev/hyperion-shared/captcha`), which the checkout uses
 * under its own tag; this class supplies the theme's class names.
 *
 * Light DOM contract: the element is light DOM, so the answer posts with the
 * surrounding form. It wraps the server-rendered field (the usual case: the
 * markup works without JavaScript and does not move on upgrade): an image
 * marked `data-hyperion-captcha-image`, an input marked
 * `data-hyperion-captcha-input` (or the first text input) and a control
 * marked `data-hyperion-captcha-reload`, which becomes the Reload button;
 * the label, name, `required` and case note are then the server's. Empty, it
 * renders the same field from its attributes.
 *
 * API: `value` (what the shopper typed), `refresh()` (a new image, the input
 * emptied; resolves to true when a new image was applied), `clear()`,
 * `focus()`.
 *
 * @summary Image CAPTCHA field with a Reload button.
 *
 * @attr form-id - Magento form id (`user_login`, ...). Required.
 * @attr refresh-url - Storefront URL of core's `captcha/refresh` action.
 * @attr image-src - Initial image; without it (and without an adopted image that has a `src`) the element asks for one as soon as it is displayed.
 * @attr image-width - Pixel width written on the image, so its box exists before the image arrives.
 * @attr image-height - Pixel height written on the image.
 * @attr case-sensitive - Boolean; shows the case note.
 * @attr required - Boolean; marks the rendered input required.
 * @attr name - Name of the rendered input; defaults to `captcha[<form-id>]`, the field core reads.
 * @attr label - Text of the rendered label and `alt` of the image.
 * @attr reload-label - Text of the rendered Reload button.
 * @attr case-note - Text shown when `case-sensitive` is set.
 * @attr error - Message of the last refused answer: marks the input invalid and is announced with it. Empty clears it.
 *
 * @fires hyperion:captcha-change - Bubbles and is composed; `detail: { formId, value }`. Sent on typing and whenever the input is emptied.
 * @fires hyperion:captcha-refresh-error - Bubbles and is composed; `detail: { formId }`. Sent when no new image could be loaded.
 *
 * @example
 * <hyperion-captcha form-id="user_login" refresh-url="/captcha/refresh/">
 *     <label for="captcha_user_login">Please type the letters and numbers below</label>
 *     <img data-hyperion-captcha-image src="/media/captcha/base/abc.png" width="200" height="50" alt="Please type the letters and numbers below">
 *     <button type="button" data-hyperion-captcha-reload>Reload captcha</button>
 *     <input type="text" id="captcha_user_login" name="captcha[user_login]" data-hyperion-captcha-input required>
 * </hyperion-captcha>
 */
export class HyperionCaptcha extends CaptchaElement {
    static classes = {
        root: 'space-y-2',
        label: 'block text-sm font-medium text-secondary',
        requiredMark: 'text-error',
        row: 'flex flex-wrap items-center gap-3',
        image: 'rounded border border-subtle bg-surface-raised',
        reload: 'text-sm font-medium text-primary hover:text-primary-hover underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-primary rounded aria-disabled:opacity-60 aria-disabled:cursor-wait',
        input: 'w-full px-4 py-2.5 border border-field rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none text-sm',
        caseNote: 'text-xs text-muted',
        error: 'text-sm text-error',
    };
}
