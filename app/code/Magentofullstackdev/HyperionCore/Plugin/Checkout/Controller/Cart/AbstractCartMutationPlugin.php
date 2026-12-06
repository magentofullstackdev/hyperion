<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Checkout\Controller\Cart;

use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Data\Form\FormKey\Validator as FormKeyValidator;

/**
 * Shared body of the cart mutation HTMX plugins (item delete, qty update).
 *
 * Response for an `HX-Request`:
 *   1. the full cart body (`#hyperion-cart-items`, items + coupon + totals)
 *      rendered from the `hyperion_checkout_cart_fragment` handle. This is
 *      the main swap for the cart page's own buttons
 *      (`hx-target="#hyperion-cart-items" hx-swap="outerHTML"`); callers
 *      that are not on the cart page (the mini-cart drawer) issue the
 *      request with `swap: none` and simply drop it.
 *   2. OOB header badge `#hyperion-mini-cart-count` from the
 *      `hyperion_checkout_minicart_count` handle: keeps the header count
 *      right after a removal and, through the badge observer in
 *      hyperion-mini-cart.js, refreshes an open drawer.
 *   3. OOB `#hyperion-notification` toast.
 *   4. Out of band parts of the action itself (`extraOutOfBandHtml()`, the
 *      analytics record of a removed line), empty by default.
 *
 * A request whose form key does not validate (an expired session, a form
 * left open in another tab) changed nothing: core's action refused it
 * silently. It gets the same body with the error toast "Your session has
 * expired" and status 422, so the page shows why nothing happened.
 *
 * The body goes through ActionResponse (event `hyperion_htmx_action_response`).
 *
 * @internal
 */
abstract class AbstractCartMutationPlugin
{
    private const HTMX_HEADER = 'HX-Request';
    private const CART_HANDLE = 'hyperion_checkout_cart_fragment';
    private const CART_BLOCK = 'hyperion.cart.items';
    private const COUNT_HANDLE = 'hyperion_checkout_minicart_count';
    private const COUNT_BLOCK = 'hyperion.minicart.count';

    /**
     * @param HttpRequest $request
     * @param RawFactory $resultRawFactory
     * @param CacheHeadersInterface $cacheHeaders
     * @param MessageCollector $messageCollector
     * @param NotificationRendererInterface $notificationRenderer
     * @param FragmentRendererInterface $fragmentRenderer
     * @param ActionResponse $actionResponse
     * @param FormKeyValidator|null $formKeyValidator Wired in di.xml for every subclass;
     *        without it the form key is not checked here (core's action still refuses it).
     */
    public function __construct(
        private readonly HttpRequest $request,
        private readonly RawFactory $resultRawFactory,
        private readonly CacheHeadersInterface $cacheHeaders,
        private readonly MessageCollector $messageCollector,
        private readonly NotificationRendererInterface $notificationRenderer,
        private readonly FragmentRendererInterface $fragmentRenderer,
        private readonly ActionResponse $actionResponse,
        private readonly ?FormKeyValidator $formKeyValidator = null
    ) {
    }

    /**
     * The action name of the `hyperion_htmx_action_response` event (ActionResponse::ACTION_*).
     *
     * @return string
     */
    abstract protected function actionName(): string;

    /**
     * @param mixed $result
     * @return mixed
     */
    protected function transform($result)
    {
        if (!$this->request->getHeader(self::HTMX_HEADER)) {
            return $result;
        }

        $formKeyValid = $this->formKeyValidator === null || $this->formKeyValidator->validate($this->request);
        if ($formKeyValid) {
            $messages = $this->messageCollector->collect();
            $errors = $this->additionalErrors();
            if ($errors !== []) {
                $messages['html'] = trim($messages['html'] . ' ' . implode(' ', $errors));
                $messages['has_error'] = true;
            }
        } else {
            $messages = $this->messageCollector->collectFailure((string) __('Your session has expired'));
        }
        $tone = $messages['has_error']
            ? NotificationRendererInterface::TONE_ERROR
            : NotificationRendererInterface::TONE_SUCCESS;

        $response = $this->resultRawFactory->create();
        if (!$formKeyValid) {
            $response->setHttpResponseCode(422);
        }
        $response->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
        $response->setContents($this->actionResponse->build(
            $this->actionName(),
            $messages,
            $this->fragmentRenderer->render(self::CART_HANDLE, self::CART_BLOCK)
            . "\n"
            . $this->fragmentRenderer->render(self::COUNT_HANDLE, self::COUNT_BLOCK, ['oob' => true])
            . "\n"
            . $this->notificationRenderer->render($messages['html'], $tone, true)
            . $this->extraOutOfBandHtml($formKeyValid && !$messages['has_error'])
        ));

        return $this->cacheHeaders->applyPrivate($response);
    }

    /**
     * Failures the message manager does not carry, as escaped HTML, printed
     * in the toast after the collected messages (the toast turns red). The
     * quantity update overrides it with the quote items' errors: core's
     * UpdatePost swallows the validation exception and adds no message.
     *
     * @return string[]
     */
    protected function additionalErrors(): array
    {
        return [];
    }

    /**
     * Out of band HTML of this action appended to the answer; it must never throw.
     *
     * @param bool $succeeded the form key was valid and no failure was collected
     * @return string
     */
    protected function extraOutOfBandHtml(bool $succeeded): string
    {
        return '';
    }
}
