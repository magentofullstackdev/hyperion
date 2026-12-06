<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Wishlist\Controller\Index;

use Magento\Catalog\Api\ProductRepositoryInterface;
use Magento\Catalog\Model\Product;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Url\EncoderInterface;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magento\Wishlist\Controller\Index\Add;
use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Gtm\EventRecord;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use Psr\Log\LoggerInterface;

/**
 * HTMX transformer for the Add-to-Wishlist controller.
 *
 * The Wishlist module's `Magento\Wishlist\Controller\Index\Plugin` runs
 * `beforeDispatch` on every wishlist controller. For guests it
 *   1. calls `Customer\Model\Session::authenticate()` -- sets HTTP 302 +
 *      `Location: /customer/account/login` on the response,
 *   2. raises the no-dispatch action flag, which makes
 *      `Magento\Framework\App\Action\Action::dispatch` *skip* `execute()`,
 *   3. enqueues the native error message "You must login or register to
 *      add items to your wishlist." into the message manager.
 *
 * Because step 2 prevents `execute()` from ever running, an
 * `afterExecute` plugin is silent on the guest path, which is why the
 * plugin hooks `afterDispatch` instead: it runs unconditionally. The
 * shared logic (guest reset, notification, OOB header counter) lives in
 * AbstractHtmxPlugin so the Remove plugin behaves identically.
 *
 * A signed-in customer's successful add also carries the GA4
 * `add_to_wishlist` record of the product the request names (out of band
 * into `#hyperion-gtag-events`) while analytics is on. The guest answer is
 * the redirect to the login page and carries none.
 *
 * @internal
 */
class AddPlugin extends AbstractHtmxPlugin
{
    private const EVENT_ADD_TO_WISHLIST = 'add_to_wishlist';

    /**
     * @param RawFactory $resultRawFactory
     * @param CustomerSession $customerSession
     * @param CacheHeadersInterface $cacheHeaders
     * @param HttpResponse $response
     * @param MessageCollector $messageCollector
     * @param NotificationRendererInterface $notificationRenderer
     * @param FragmentRendererInterface $fragmentRenderer
     * @param UrlInterface $urlBuilder
     * @param EncoderInterface $urlEncoder
     * @param RequestContext $requestContext
     * @param ScopeConfigInterface $scopeConfig
     * @param ActionResponse $actionResponse
     * @param GoogleGtag $gtag
     * @param EventRecord $eventRecord
     * @param ProductRepositoryInterface $productRepository
     * @param StoreManagerInterface $storeManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        RawFactory $resultRawFactory,
        CustomerSession $customerSession,
        CacheHeadersInterface $cacheHeaders,
        HttpResponse $response,
        MessageCollector $messageCollector,
        NotificationRendererInterface $notificationRenderer,
        FragmentRendererInterface $fragmentRenderer,
        UrlInterface $urlBuilder,
        EncoderInterface $urlEncoder,
        RequestContext $requestContext,
        ScopeConfigInterface $scopeConfig,
        ActionResponse $actionResponse,
        private readonly GoogleGtag $gtag,
        private readonly EventRecord $eventRecord,
        private readonly ProductRepositoryInterface $productRepository,
        private readonly StoreManagerInterface $storeManager,
        private readonly LoggerInterface $logger
    ) {
        parent::__construct(
            $resultRawFactory,
            $customerSession,
            $cacheHeaders,
            $response,
            $messageCollector,
            $notificationRenderer,
            $fragmentRenderer,
            $urlBuilder,
            $urlEncoder,
            $requestContext,
            $scopeConfig,
            $actionResponse
        );
    }

    /**
     * @param Add $subject
     * @param mixed $result Whatever execute() returned, or null when the
     *                     wishlist module's beforeDispatch raised the
     *                     no-dispatch flag for a guest.
     * @param RequestInterface $request
     * @return mixed
     */
    public function afterDispatch(Add $subject, $result, RequestInterface $request)
    {
        return $this->transform($result, $request);
    }

    /**
     * @inheritDoc
     */
    protected function actionName(): string
    {
        return ActionResponse::ACTION_WISHLIST_ADD;
    }

    /**
     * The `add_to_wishlist` record of the product the request names (the `product` parameter, current store).
     *
     * @param HttpRequest $request
     * @param bool $succeeded
     * @return string
     */
    protected function extraOutOfBandHtml(HttpRequest $request, bool $succeeded): string
    {
        $productId = (int) $request->getParam('product');
        if (!$succeeded || $productId <= 0) {
            return '';
        }
        try {
            if (!$this->gtag->isEnabled()) {
                return '';
            }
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
