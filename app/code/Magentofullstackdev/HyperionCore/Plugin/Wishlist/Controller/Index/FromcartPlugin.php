<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Wishlist\Controller\Index;

use Magento\Catalog\Api\ProductRepositoryInterface;
use Magento\Catalog\Model\Product;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magento\Store\Model\StoreManagerInterface;
use Magento\Wishlist\Controller\Index\Fromcart;
use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Gtm\EventRecord;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use Psr\Log\LoggerInterface;

/**
 * HTMX transformer for core's "Move to Wishlist" (wishlist/index/fromcart).
 *
 * The cart page's button posts the quote item id; core moves the item and
 * would redirect back to the cart. For an `HX-Request` the answer is the
 * cart body (`#hyperion-cart-items`, the main swap), the header mini-cart
 * badge and the header wishlist counter out of band, and the toast.
 * Guests never see the button (the cart offers it to customers only), and
 * core's authentication redirect stays untouched for them.
 *
 * The body goes through ActionResponse (event `hyperion_htmx_action_response`,
 * action `wishlist_fromcart`).
 *
 * While analytics is on, a successful move also carries the GA4
 * `add_to_wishlist` record of the product (out of band into
 * `#hyperion-gtag-events`). The request names the cart line only, so its
 * product is read before the action runs: the line is gone afterwards.
 *
 * @internal
 */
class FromcartPlugin implements ResetAfterRequestInterface
{
    private const HTMX_HEADER = 'HX-Request';
    private const CART_HANDLE = 'hyperion_checkout_cart_fragment';
    private const CART_BLOCK = 'hyperion.cart.items';
    private const COUNT_HANDLE = 'hyperion_checkout_minicart_count';
    private const COUNT_BLOCK = 'hyperion.minicart.count';
    private const WISHLIST_HANDLE = 'hyperion_customer_wishlist';
    private const WISHLIST_BLOCK = 'hyperion.customer.wishlist.fragment';
    private const EVENT_ADD_TO_WISHLIST = 'add_to_wishlist';

    /** Product of the line this request names, kept from before the action; 0 without one. */
    private int $productId = 0;

    /**
     * @param RawFactory $resultRawFactory
     * @param CacheHeadersInterface $cacheHeaders
     * @param MessageCollector $messageCollector
     * @param NotificationRendererInterface $notificationRenderer
     * @param FragmentRendererInterface $fragmentRenderer
     * @param ActionResponse $actionResponse
     * @param CheckoutSession $checkoutSession
     * @param GoogleGtag $gtag
     * @param EventRecord $eventRecord
     * @param ProductRepositoryInterface $productRepository
     * @param StoreManagerInterface $storeManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly RawFactory $resultRawFactory,
        private readonly CacheHeadersInterface $cacheHeaders,
        private readonly MessageCollector $messageCollector,
        private readonly NotificationRendererInterface $notificationRenderer,
        private readonly FragmentRendererInterface $fragmentRenderer,
        private readonly ActionResponse $actionResponse,
        private readonly CheckoutSession $checkoutSession,
        private readonly GoogleGtag $gtag,
        private readonly EventRecord $eventRecord,
        private readonly ProductRepositoryInterface $productRepository,
        private readonly StoreManagerInterface $storeManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Keep the product of the line the request names (the `item` parameter, as core reads it).
     *
     * @param Fromcart $subject
     * @return null
     */
    public function beforeExecute(Fromcart $subject)
    {
        $this->productId = 0;
        try {
            $request = $subject->getRequest();
            if (!$request instanceof HttpRequest || !$request->getHeader(self::HTMX_HEADER)) {
                return null;
            }
            $itemId = (int) $request->getParam('item');
            if ($itemId <= 0 || !$this->gtag->isEnabled()) {
                return null;
            }
            $item = $this->checkoutSession->getQuote()->getItemById($itemId);
            if ($item instanceof QuoteItem) {
                $this->productId = (int) $item->getData('product_id');
            }
        } catch (\Throwable $e) {
            $this->logger->warning(
                self::class . ': the product of the add_to_wishlist event was not read -- ' . $e->getMessage()
            );
        }

        return null;
    }

    /**
     * The htmx answer of the move; the kept product is given to this answer only.
     *
     * @param Fromcart $subject
     * @param mixed $result
     * @param RequestInterface $request
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterDispatch(Fromcart $subject, $result, RequestInterface $request)
    {
        if (!$request instanceof HttpRequest || !$request->getHeader(self::HTMX_HEADER)) {
            return $result;
        }

        $moved = $this->messageCollector->hasOnlySuccess() ? $this->productId : 0;
        $this->productId = 0;
        $messages = $this->messageCollector->collect();
        $tone = $messages['has_error']
            ? NotificationRendererInterface::TONE_ERROR
            : NotificationRendererInterface::TONE_SUCCESS;

        $response = $this->resultRawFactory->create();
        $response->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
        $response->setContents($this->actionResponse->build(
            ActionResponse::ACTION_WISHLIST_FROMCART,
            $messages,
            $this->fragmentRenderer->render(self::CART_HANDLE, self::CART_BLOCK)
            . "\n"
            . $this->fragmentRenderer->render(self::COUNT_HANDLE, self::COUNT_BLOCK, ['oob' => true])
            . "\n"
            . $this->fragmentRenderer->render(self::WISHLIST_HANDLE, self::WISHLIST_BLOCK, ['oob' => true])
            . "\n"
            . $this->notificationRenderer->render($messages['html'], $tone, true)
            . $this->addToWishlistRecordHtml($moved)
        ));

        return $this->cacheHeaders->applyPrivate($response);
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->productId = 0;
    }

    /**
     * The `add_to_wishlist` record of the product (current store); `''` for 0 and on a failure, which is logged.
     *
     * @param int $productId
     * @return string
     */
    private function addToWishlistRecordHtml(int $productId): string
    {
        if ($productId <= 0) {
            return '';
        }
        try {
            $product = $this->productRepository->getById(
                $productId,
                false,
                (int) $this->storeManager->getStore()->getId()
            );
            if (!$product instanceof Product) {
                return '';
            }

            return $this->eventRecord->renderOutOfBand([
                ['name' => self::EVENT_ADD_TO_WISHLIST, 'payload' => $this->gtag->addToWishlist($product)],
            ]);
        } catch (\Throwable $e) {
            $this->logger->warning(
                self::class . ': the add_to_wishlist record was not rendered -- ' . $e->getMessage()
            );

            return '';
        }
    }
}
