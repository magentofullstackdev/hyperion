<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Plugin\Webapi;

use Magento\Framework\Webapi\Exception as WebapiException;
use Magento\Framework\Webapi\Rest\Request as RestRequest;
use Magento\Framework\Webapi\Rest\Response as RestResponse;
use Magento\InventoryInStorePickupApi\Api\Data\SearchRequestInterface;
use Magento\InventoryInStorePickupApi\Api\GetPickupLocationsInterface;
use Magentofullstackdev\HyperionCore\Model\Security\RateLimiter;
use Psr\Log\LoggerInterface;

/**
 * Request budget of the pickup location search, route group `pickup_search`
 * (`hyperion/security/pickup_search_limit` per 10 seconds and client).
 *
 * The route is anonymous in core and, with a geocoding distance provider,
 * every new search term may be a paid call to that provider. A refused call
 * answers HTTP 429 with `Retry-After`.
 *
 * Core calls the same service while it collects rates and totals, inside
 * other REST routes (the shipping estimate, the shipping information): only a
 * request to the pickup location route itself is counted. The client is the
 * address `RateLimiter` resolves from the request (`ClientAddress`: the peer,
 * or the forwarded address behind a known proxy), with no session involved.
 *
 * The check is fail-open: a limiter that fails is logged and the search runs.
 *
 * @internal
 */
class RateLimitPickupLocations
{
    public const GROUP = 'pickup_search';
    public const HTTP_TOO_MANY_REQUESTS = 429;

    /** The route path, with or without the store code segment and the trailing slash. */
    private const ROUTE_PATTERN = '#/V1/inventory/in-store-pickup/pickup-locations/?$#';

    /**
     * @param RateLimiter $rateLimiter
     * @param RestRequest $request
     * @param RestResponse $response
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly RateLimiter $rateLimiter,
        private readonly RestRequest $request,
        private readonly RestResponse $response,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Refuses the search once the client spent the budget of the window.
     *
     * @param GetPickupLocationsInterface $subject
     * @param SearchRequestInterface $searchRequest
     * @return null
     * @throws WebapiException HTTP 429 over the budget
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function beforeExecute(GetPickupLocationsInterface $subject, SearchRequestInterface $searchRequest)
    {
        if (!$this->isOverBudget()) {
            return null;
        }
        $this->response->setHeader('Retry-After', (string) RateLimiter::WINDOW_SECONDS, true);
        throw new WebapiException(
            __(
                'You sent too many requests in a short time. Please wait %1 seconds and try again.',
                RateLimiter::WINDOW_SECONDS
            ),
            0,
            self::HTTP_TOO_MANY_REQUESTS
        );
    }

    /**
     * Whether this call is a search of the pickup location route over the client's budget.
     *
     * @return bool
     */
    private function isOverBudget(): bool
    {
        try {
            if (!$this->rateLimiter->isEnabled()) {
                return false;
            }
            if (!preg_match(self::ROUTE_PATTERN, (string) $this->request->getPathInfo())) {
                return false;
            }
            return !$this->rateLimiter->hit(self::GROUP);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion pickup search rate limiter skipped: ' . $e->getMessage(), [
                'exception' => $e,
            ]);
            return false;
        }
    }
}
