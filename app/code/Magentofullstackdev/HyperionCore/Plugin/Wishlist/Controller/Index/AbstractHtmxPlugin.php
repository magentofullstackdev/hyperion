<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Wishlist\Controller\Index;

use Magento\Customer\Model\Session as CustomerSession;
use Magento\Customer\Model\Url as CustomerUrl;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Url\EncoderInterface;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\ScopeInterface;
use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;

/**
 * Shared body of the wishlist Add / Remove HTMX plugins.
 *
 * For an `HX-Request` the native redirect result is replaced by a raw
 * fragment made of:
 *   1. the `#hyperion-notification` toast (in-target swap), and
 *   2. the header wishlist counter from the `hyperion_customer_wishlist`
 *      fragment handle, marked `hx-swap-oob` so HTMX splices it over the
 *      existing `#hyperion-wishlist-count` anchor, and
 *   3. out of band parts of the action itself (`extraOutOfBandHtml()`, the
 *      analytics record of an added product), empty by default.
 *
 * Guests: the wishlist module's beforeDispatch already stored the add
 * request and the referer in the session (`BeforeWishlistRequest`,
 * `BeforeWishlistUrl`), queued "You must login or register..." and set a
 * 302 to the login page, skipping execute(). The browser follows the 302 of
 * an XHR transparently, so htmx would swap the login page's markup into the
 * toast; the response is turned into a 200 with `HX-Redirect` to the login
 * page instead. From there core does the rest: the login lands on the add
 * action (`BeforeAuthUrl`), the plugin replays the stored request and the
 * visitor returns to the product with the item in the wish list. The queued
 * message stays in the session for the login page.
 *
 * A customer's body goes through ActionResponse (event
 * `hyperion_htmx_action_response`); the guest answer carries no body to
 * extend (htmx follows `HX-Redirect` and ignores it) and dispatches nothing.
 *
 * @internal
 */
abstract class AbstractHtmxPlugin
{
    private const HTMX_HEADER = 'HX-Request';
    private const FRAGMENT_HANDLE = 'hyperion_customer_wishlist';
    private const FRAGMENT_BLOCK = 'hyperion.customer.wishlist.fragment';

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
     */
    public function __construct(
        private readonly RawFactory $resultRawFactory,
        private readonly CustomerSession $customerSession,
        private readonly CacheHeadersInterface $cacheHeaders,
        private readonly HttpResponse $response,
        private readonly MessageCollector $messageCollector,
        private readonly NotificationRendererInterface $notificationRenderer,
        private readonly FragmentRendererInterface $fragmentRenderer,
        private readonly UrlInterface $urlBuilder,
        private readonly EncoderInterface $urlEncoder,
        private readonly RequestContext $requestContext,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly ActionResponse $actionResponse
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
    protected function transform($result, RequestInterface $request)
    {
        if (!$request instanceof HttpRequest || !$request->getHeader(self::HTMX_HEADER)) {
            return $result;
        }

        $response = $this->resultRawFactory->create();
        $response->setHeader('Content-Type', 'text/html; charset=UTF-8', true);

        if (!$this->customerSession->isLoggedIn()) {
            // Neutralize the 302 + Location set by Customer\Model\Session::authenticate()
            // and let htmx navigate to the login page instead.
            $this->response->setHttpResponseCode(200);
            $this->response->clearHeader('Location');
            $response->setHeader('HX-Redirect', $this->getLoginUrl(), true);
            $response->setContents('');

            return $this->cacheHeaders->applyPrivate($response);
        }

        $messages = $this->messageCollector->collect();
        $tone = $messages['has_error']
            ? NotificationRendererInterface::TONE_ERROR
            : NotificationRendererInterface::TONE_SUCCESS;
        $response->setContents($this->actionResponse->build(
            $this->actionName(),
            $messages,
            $this->notificationRenderer->render($messages['html'], $tone)
            . "\n"
            . $this->fragmentRenderer->render(self::FRAGMENT_HANDLE, self::FRAGMENT_BLOCK, ['oob' => true])
            . $this->extraOutOfBandHtml($request, !$messages['has_error'])
        ));

        return $this->cacheHeaders->applyPrivate($response);
    }

    /**
     * Out of band HTML of a signed-in customer's answer; it must never throw.
     *
     * @param HttpRequest $request
     * @param bool $succeeded no failure was collected
     * @return string
     */
    protected function extraOutOfBandHtml(HttpRequest $request, bool $succeeded): string
    {
        return '';
    }

    /**
     * The login URL with the page the request was issued from as referer
     * (core would put the add action's own URL there). After the login core
     * sends the visitor to `BeforeAuthUrl` first, the referer only matters
     * when nothing is stored.
     */
    private function getLoginUrl(): string
    {
        $params = [];
        $current = $this->requestContext->getCurrentUrl();
        $toDashboard = $this->scopeConfig->isSetFlag(
            CustomerUrl::XML_PATH_CUSTOMER_STARTUP_REDIRECT_TO_DASHBOARD,
            ScopeInterface::SCOPE_STORE
        );
        if ($current !== null && !$toDashboard) {
            $params[CustomerUrl::REFERER_QUERY_PARAM_NAME] = $this->urlEncoder->encode($current);
        }

        return $this->urlBuilder->getUrl(CustomerUrl::ROUTE_ACCOUNT_LOGIN, $params);
    }
}
