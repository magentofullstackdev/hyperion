<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Framework\App\Request;

use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\CsrfAwareActionInterface;
use Magento\Framework\App\Request\CsrfValidator;
use Magento\Framework\App\Request\InvalidRequestException;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Escaper;
use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Psr\Log\LoggerInterface;

/**
 * The answer to an htmx request whose form key does not validate.
 *
 * Core's CsrfValidator runs in the front controller before any action and
 * answers a state-changing POST with an invalid or missing form key by a 302
 * to the referer and a queued "Invalid Form Key" message. htmx follows the
 * redirect and receives a whole page where it expects fragments. For a
 * request that carries `HX-Request: true` the refusal is answered instead
 * with status 422, `private, no-store`, `HX-Reswap: none` and the error toast
 * as an out-of-band swap: the page keeps what it shows, the toast says why
 * nothing happened, and no message is left in the session.
 *
 * The answer leaves the `X-Magento-Vary` cookie alone: the refusal comes
 * before the action, so the context plugins that run with the action never
 * filled the HTTP context, and core's page cache plugin on sendResponse()
 * would compare that empty context with the request's cookie, replace the
 * private headers and delete the cookie (a signed in customer would then get
 * the guest copies of cached pages until the next uncached page). The
 * response is flagged `NotCacheable`, the metadata that plugin honors.
 *
 * Only the answer changes. Core's validation always runs, and a request it
 * refuses is still refused: the plugin rethrows an InvalidRequestException in
 * every case, so the action never executes. Actions implementing
 * CsrfAwareActionInterface own their failure answer and keep it; any error
 * while building the htmx answer falls back to core's exception.
 *
 * @internal
 */
class CsrfValidatorPlugin
{
    private const STATUS = 422;

    /** Response metadata core's page cache HttpPlugin reads before it touches headers and the vary cookie. */
    private const NOT_CACHEABLE = 'NotCacheable';

    /**
     * @param RequestContext $requestContext
     * @param RawFactory $resultRawFactory
     * @param CacheHeadersInterface $cacheHeaders
     * @param NotificationRendererInterface $notificationRenderer
     * @param Escaper $escaper
     * @param LoggerInterface $logger
     * @param HttpResponse $response The response the front controller sends.
     */
    public function __construct(
        private readonly RequestContext $requestContext,
        private readonly RawFactory $resultRawFactory,
        private readonly CacheHeadersInterface $cacheHeaders,
        private readonly NotificationRendererInterface $notificationRenderer,
        private readonly Escaper $escaper,
        private readonly LoggerInterface $logger,
        private readonly HttpResponse $response
    ) {
    }

    /**
     * Run core's validation; replace the answer of a refused htmx request.
     *
     * @param CsrfValidator $subject
     * @param callable $proceed
     * @param RequestInterface $request
     * @param ActionInterface $action
     * @return void
     * @throws InvalidRequestException Whenever core's validation refuses the request.
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function aroundValidate(
        CsrfValidator $subject,
        callable $proceed,
        RequestInterface $request,
        ActionInterface $action
    ): void {
        try {
            $proceed($request, $action);
        } catch (InvalidRequestException $refusal) {
            throw $this->answerFor($action, $refusal);
        }
    }

    /**
     * The exception the front controller receives for a refused request.
     *
     * @param ActionInterface $action
     * @param InvalidRequestException $refusal Core's exception.
     * @return InvalidRequestException
     */
    private function answerFor(ActionInterface $action, InvalidRequestException $refusal): InvalidRequestException
    {
        if ($action instanceof CsrfAwareActionInterface || !$this->requestContext->isHtmx()) {
            return $refusal;
        }
        try {
            $result = $this->resultRawFactory->create();
            $result->setHttpResponseCode(self::STATUS);
            $result->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
            $result->setHeader('HX-Reswap', 'none', true);
            $result->setContents($this->notificationRenderer->render(
                (string) $this->escaper->escapeHtml((string) __('Your session has expired')),
                NotificationRendererInterface::TONE_ERROR,
                true
            ));
            $this->response->setMetadata(self::NOT_CACHEABLE, true);

            return new InvalidRequestException($this->cacheHeaders->applyPrivate($result), []);
        } catch (\Throwable $e) {
            $this->logger->error(
                'Hyperion CsrfValidatorPlugin: could not build the htmx answer -- ' . $e->getMessage()
            );
            return $refusal;
        }
    }
}
