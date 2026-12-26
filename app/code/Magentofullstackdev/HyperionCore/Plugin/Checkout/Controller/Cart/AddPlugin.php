<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Checkout\Controller\Cart;

use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Gtm\EventRecord;
use Magentofullstackdev\HyperionCore\Model\Gtm\PendingEvents;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magento\Checkout\Controller\Cart\Add;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Escaper;
use Magento\Framework\Locale\FormatInterface;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\BlockFactory;
use Magento\Framework\View\Element\Template;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magento\Store\Model\ScopeInterface;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use Psr\Log\LoggerInterface;

/**
 * HTMX response shaper for POST /checkout/cart/add.
 *
 * Intercepts the native cart-add controller on HX-Request POSTs and
 * returns the Hyperion notification fragment (and the OOB mini-cart
 * count) using the `Magentofullstackdev_HyperionCatalog::product/addtocart-response.phtml`
 * template -- rendered directly through a standalone Template block so
 * the response never depends on the full page layout tree. Loading the
 * "default" handle in a fragment response was causing a duplicate
 * `subscribe` child on `hyperion.footer` (the default handle declares it
 * and `<update handle="default"/>` re-registers it inside a different
 * layout context), which blew up the render and left HTMX following the
 * native 302 redirect -- reproducing the full PDP inside the notification
 * target.
 *
 * Only HTMX requests (HX-Request header present) are intercepted; standard
 * form POSTs fall through to Magento's native redirect behavior.
 *
 * Messages go through Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector:
 * it interprets the complex `addCartSuccessMessage` the same way the core
 * messages block does, and it treats NOTICE messages ("You need to choose
 * options for your item.", which Magento queues via `setUseNotice(true)`)
 * as failures, so a missing swatch selection yields a red toast and a 422
 * instead of a green "success".
 *
 * The body goes through ActionResponse (event `hyperion_htmx_action_response`,
 * action `cart_add`).
 *
 * With "After Adding a Product Redirect to Shopping Cart"
 * (`checkout/cart/redirect_to_cart`) on, a successful add answers an empty
 * 200 with `HX-Redirect` to the cart instead, and htmx navigates there like
 * the native form would. The messages are not collected on that path: core's
 * message plugin moves them into the `mage-messages` cookie when the result
 * renders, and the cart page shows them. A refused add (any error, warning or
 * notice) keeps the toast in place. The redirect carries no body, so it
 * dispatches no `hyperion_htmx_action_response`; its `add_to_cart` event is
 * queued in the session (Model\Gtm\PendingEvents) and reaches the cart page
 * with its header state answer, once.
 *
 * The `add_to_cart` payload describes the lines this request created or
 * increased: every visible quote line core gave a `qty_to_add` while adding
 * (the parent line of a configurable, each chosen child of a grouped
 * product), reported with that quantity, never the line total. The toast
 * answer carries it as an out of band record
 * (Model\Gtm\EventRecord); building it never changes the answer.
 *
 * An add made by an express button (the request carries `X-Hyperion-Express`
 * with any non-empty value) is never redirected: the button goes on with its
 * own flow on the same page, so it gets the toast answer of an ordinary add.
 *
 * The toast comes from NotificationRendererInterface (passed to the template
 * as `notification_html`); a successful add carries the "View cart" action and
 * the `HX-Trigger: {"hyperion:cart-added":{"productId":N}}` header, which htmx
 * dispatches on the requesting form (the button's "Added" state, the optional
 * mini-cart opening). An express add gets no trigger: its own flow goes on and
 * must not open the mini-cart over it.
 *
 * @internal
 */
class AddPlugin
{
    private const HTMX_HEADER = 'HX-Request';
    private const EXPRESS_HEADER = 'X-Hyperion-Express';
    private const TRIGGER_HEADER = 'HX-Trigger';
    private const EVENT_CART_ADDED = 'hyperion:cart-added';
    private const RESPONSE_TEMPLATE = 'Magentofullstackdev_HyperionCatalog::product/addtocart-response.phtml';
    private const EVENT_ADD_TO_CART = 'add_to_cart';
    private const CART_LINK_USE_QTY_PATH = 'checkout/cart_link/use_qty';

    /**
     * @param HttpRequest $request
     * @param RawFactory $resultRawFactory
     * @param BlockFactory $blockFactory
     * @param MessageCollector $messageCollector
     * @param CheckoutSession $checkoutSession
     * @param CacheHeadersInterface $cacheHeaders
     * @param LoggerInterface $logger
     * @param GoogleGtag $gtag
     * @param ActionResponse $actionResponse
     * @param ScopeConfigInterface $scopeConfig
     * @param UrlInterface $urlBuilder
     * @param NotificationRendererInterface $notificationRenderer
     * @param Escaper $escaper
     * @param EventRecord $eventRecord
     * @param PendingEvents $pendingEvents
     * @param FormatInterface $localeFormat
     */
    public function __construct(
        private readonly HttpRequest $request,
        private readonly RawFactory $resultRawFactory,
        private readonly BlockFactory $blockFactory,
        private readonly MessageCollector $messageCollector,
        private readonly CheckoutSession $checkoutSession,
        private readonly CacheHeadersInterface $cacheHeaders,
        private readonly LoggerInterface $logger,
        private readonly GoogleGtag $gtag,
        private readonly ActionResponse $actionResponse,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly UrlInterface $urlBuilder,
        private readonly NotificationRendererInterface $notificationRenderer,
        private readonly Escaper $escaper,
        private readonly EventRecord $eventRecord,
        private readonly PendingEvents $pendingEvents,
        private readonly FormatInterface $localeFormat
    ) {
    }

    /**
     * @param Add $subject
     * @param mixed $result
     * @return mixed
     */
    public function afterExecute(Add $subject, $result)
    {
        if (!$this->request->getHeader(self::HTMX_HEADER)) {
            return $result;
        }

        try {
            if ($this->shouldRedirectToCart()) {
                $this->queueAddToCart();
                $response = $this->resultRawFactory->create();
                $response->setHttpResponseCode(200);
                $response->setHeader('HX-Redirect', $this->urlBuilder->getUrl('checkout/cart'), true);
                $response->setContents('');

                return $this->cacheHeaders->applyPrivate($response);
            }

            $messages = $this->messageCollector->collect();
            $isError = $messages['has_error'];

            $html = $this->actionResponse->build(
                ActionResponse::ACTION_CART_ADD,
                $messages,
                $this->renderHandle($messages['html'], $isError)
            );

            $response = $this->resultRawFactory->create();
            $response->setHttpResponseCode($isError ? 422 : 200);
            $response->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
            if (!$isError && !$this->isExpressAdd()) {
                $response->setHeader(self::TRIGGER_HEADER, $this->cartAddedTrigger(), true);
            }
            $response->setContents($html);

            return $this->cacheHeaders->applyPrivate($response);
        } catch (\Throwable $e) {
            $this->logger->error(
                'Hyperion AddPlugin: failed to render add-to-cart response -- ' . $e->getMessage()
            );

            $response = $this->resultRawFactory->create();
            $response->setHttpResponseCode(500);
            $response->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
            $response->setContents('');
            return $this->cacheHeaders->applyPrivate($response);
        }
    }

    /**
     * True when the answer to this add is the redirect to the cart.
     *
     * No express button made the request, the store sends the shopper to the
     * cart and the add succeeded: a success message queued and no failure (the
     * queue is not cleared).
     *
     * @return bool
     */
    private function shouldRedirectToCart(): bool
    {
        return !$this->isExpressAdd()
            && $this->scopeConfig->isSetFlag('checkout/cart/redirect_to_cart', ScopeInterface::SCOPE_STORE)
            && $this->messageCollector->hasOnlySuccess();
    }

    /**
     * True when an express button marked the request with a non-empty `X-Hyperion-Express`.
     *
     * @return bool
     */
    private function isExpressAdd(): bool
    {
        return trim((string) $this->request->getHeader(self::EXPRESS_HEADER)) !== '';
    }

    /**
     * Render the addtocart-response template directly, bypassing the
     * full page layout tree. We only need a single Template block with
     * a handful of data fields, so there's no reason to spin up the
     * whole layout (which also makes this resilient to unrelated layout
     * errors -- e.g. duplicate `subscribe` children on `hyperion.footer`
     * when the response handle inherits `default`).
     */
    private function renderHandle(string $messageHtml, bool $isError): string
    {
        /** @var Template $block */
        $block = $this->blockFactory->createBlock(Template::class);
        $block->setTemplate(self::RESPONSE_TEMPLATE);
        $block->setData('message_html', $messageHtml);
        $block->setData('notification_html', $this->renderNotification($messageHtml, $isError));
        $block->setData('is_error', $isError);
        $block->setData('item_count', $this->resolveItemCount());
        $block->setData('gtag_record_html', $isError ? '' : $this->addToCartRecordHtml());

        return (string) $block->toHtml();
    }

    /**
     * The toast of this answer: the collected messages (a default phrase when
     * the queue held none), and the "View cart" action after a successful add.
     *
     * @param string $messageHtml Escaped by MessageCollector.
     * @param bool $isError
     * @return string
     */
    private function renderNotification(string $messageHtml, bool $isError): string
    {
        if (trim($messageHtml) === '') {
            $messageHtml = (string) $this->escaper->escapeHtml(
                $isError
                    ? (string) __('Sorry, we could not add this item to your cart.')
                    : (string) __('Added to your cart.')
            );
        }
        if ($isError) {
            return $this->notificationRenderer->render($messageHtml, NotificationRendererInterface::TONE_ERROR);
        }

        return $this->notificationRenderer->render(
            $messageHtml,
            NotificationRendererInterface::TONE_SUCCESS,
            false,
            ['label' => (string) __('View cart'), 'url' => $this->urlBuilder->getUrl('checkout/cart')]
        );
    }

    /**
     * The `HX-Trigger` value of a successful add: the product the request added
     * (`last_added_product_id` of the checkout session, the `product` parameter
     * otherwise).
     *
     * @return string
     */
    private function cartAddedTrigger(): string
    {
        $productId = (int) $this->checkoutSession->getData('last_added_product_id');
        if ($productId <= 0) {
            $productId = (int) $this->request->getParam('product');
        }

        return (string) json_encode([self::EVENT_CART_ADDED => ['productId' => $productId]]);
    }

    /**
     * The `add_to_cart` record of this add as an out of band part for the toast answer; `''` without one.
     *
     * @return string
     */
    private function addToCartRecordHtml(): string
    {
        $payload = $this->addToCartPayload();
        if ($payload === null) {
            return '';
        }
        try {
            return $this->eventRecord->renderOutOfBand([['name' => self::EVENT_ADD_TO_CART, 'payload' => $payload]]);
        } catch (\Throwable $e) {
            $this->logger->warning(self::class . ': the add_to_cart record was not rendered -- ' . $e->getMessage());

            return '';
        }
    }

    /**
     * Queue the `add_to_cart` event of an add answered with the redirect to the cart.
     *
     * The cart page receives it with its header state answer.
     *
     * @return void
     */
    private function queueAddToCart(): void
    {
        $payload = $this->addToCartPayload();
        if ($payload === null) {
            return;
        }
        try {
            $this->pendingEvents->push(self::EVENT_ADD_TO_CART, $payload);
        } catch (\Throwable $e) {
            $this->logger->warning(self::class . ': the add_to_cart event was not queued -- ' . $e->getMessage());
        }
    }

    /**
     * The GA4 `add_to_cart` payload of the lines this request added.
     *
     * Null while analytics is off or when no line can be found (a failure is logged).
     *
     * @return array<string, mixed>|null
     */
    private function addToCartPayload(): ?array
    {
        if (!$this->gtag->isEnabled()) {
            return null;
        }
        try {
            $lines = $this->addedLines($this->checkoutSession->getQuote());
            if ($lines === []) {
                return null;
            }

            return $this->gtag->addToCartLines($lines);
        } catch (\Throwable $e) {
            $this->logger->warning(self::class . ': the add_to_cart event was not built -- ' . $e->getMessage());

            return null;
        }
    }

    /**
     * The visible lines this request created or increased, with the quantity it added to each.
     *
     * Core marks every line an add touches with `qty_to_add` (`Quote\Item::addQty()`,
     * the quantity of the request parsed for the store's locale). Every marked line
     * among the visible ones (`getAllVisibleItems()` leaves out the lines that have a
     * parent line) is reported, in the order of the quote: one line for a
     * simple product, a configurable (its parent line, which carries the chosen
     * variant's SKU) or a bundle, one line per chosen child of a grouped product.
     * Without a marked line, the first visible line of `last_added_product_id` is
     * reported with the request's `qty`.
     *
     * @param Quote $quote
     * @return array<int, array{item: QuoteItem, qty: float}>
     */
    private function addedLines(Quote $quote): array
    {
        $lastAdded = (int) $this->checkoutSession->getData('last_added_product_id');
        $touched = [];
        $fallback = null;
        foreach ($quote->getAllVisibleItems() as $item) {
            $qtyToAdd = (float) $item->getData('qty_to_add');
            if ($qtyToAdd > 0) {
                $touched[] = ['item' => $item, 'qty' => $qtyToAdd];
            }
            if ($fallback === null && $lastAdded > 0 && (int) $item->getData('product_id') === $lastAdded) {
                $fallback = $item;
            }
        }
        if ($touched !== []) {
            return $touched;
        }

        return $fallback === null ? [] : [['item' => $fallback, 'qty' => $this->requestedQty()]];
    }

    /**
     * The request's `qty` as a number in the store's locale; 1 when absent or not positive.
     *
     * `2,5` is 2.5 where the comma is the decimal separator.
     *
     * @return float
     */
    private function requestedQty(): float
    {
        $qty = $this->request->getParam('qty');
        if (!is_scalar($qty) || trim((string) $qty) === '') {
            return 1.0;
        }
        $number = (float) $this->localeFormat->getNumber(trim((string) $qty));

        return $number > 0 ? $number : 1.0;
    }

    /**
     * The count of the header badge, by the same rule as the header state
     * answer: the sum of the quantities while `checkout/cart_link/use_qty` is
     * on (at most two decimals, a whole sum is an int), the number of lines
     * otherwise. A failure is logged and counts as 0: the header state request
     * of the next page prints the right one.
     *
     * @return float|int
     */
    private function resolveItemCount(): float|int
    {
        try {
            $quote = $this->checkoutSession->getQuote();
            if (!$this->scopeConfig->isSetFlag(self::CART_LINK_USE_QTY_PATH, ScopeInterface::SCOPE_STORE)) {
                return (int) $quote->getItemsCount();
            }
            $qty = round((float) $quote->getItemsQty(), 2);

            return $qty === floor($qty) ? (int) $qty : $qty;
        } catch (\Throwable $e) {
            $this->logger->warning(
                'Hyperion AddPlugin: could not resolve cart item count -- ' . $e->getMessage()
            );
            return 0;
        }
    }
}
