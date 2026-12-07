<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Controller\Search;

use Magento\Framework\App\Action\HttpPostActionInterface;
use Magento\Framework\App\CacheInterface;
use Magento\Framework\App\CsrfAwareActionInterface;
use Magento\Framework\App\Request\InvalidRequestException;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Data\Form\FormKey\Validator as FormKeyValidator;
use Magento\Search\Model\Query;
use Magento\Search\Model\QueryFactory;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Magentofullstackdev\HyperionCore\Model\Security\ClientAddress;
use Psr\Log\LoggerInterface;

/**
 * POST /hyperion/search/log (fields `q` and `form_key`)
 *
 * Counts one search of a term whose results page was served on core's
 * cacheable path (ViewModel\SearchBeacon prints the marker the theme script
 * reads). Like core's CatalogSearch `SearchTermsLog\Save`, the term model
 * comes from `QueryFactory::get()` (the same preparation as the results
 * page: trim, maximum length, stop words), a term shorter than the minimum
 * query length is not counted, and the popularity is incremented. The
 * result count of the term is saved with it: the value core's result block
 * recorded when the page was rendered, since a page served from the cache
 * does not compute it again. A term without a row yet gets no count. A
 * term model other than core's `Query` (a preference on the factory) has
 * no popularity to save: nothing is counted and a warning is logged.
 *
 * One count per client, store and term every 300 seconds: a key in the
 * application cache (client address from ClientAddress, without tags, so no
 * cache clean by tag drops it early); a repeated request answers like a
 * counted one and writes nothing. The route counts against the `search_log`
 * rate limit group (etc/frontend/di.xml), which answers 429 above the
 * budget. The route is private: it is not a public route of the edge cache.
 *
 * Answers: 204 without a body, `Cache-Control: private, no-store` and
 * `X-Robots-Tag: noindex` (counted, repeated or nothing to count); 422 with
 * the same headers for a missing or invalid form key (no redirect and no
 * session message: the request comes from a script the shopper never sees);
 * 500 when the write fails. A GET is refused too: core checks the form key
 * before the HTTP method and this action asks for the key whatever the
 * method, so a GET without a valid form key answers the same 422; one that
 * carries a valid key reaches core's method validation and answers 404, as
 * on every POST-only action.
 */
class Log implements HttpPostActionInterface, CsrfAwareActionInterface
{
    public const DEDUPE_LIFETIME = 300;
    private const STATUS_COUNTED = 204;
    private const STATUS_INVALID_FORM_KEY = 422;
    private const STATUS_FAILED = 500;
    private const CACHE_PREFIX = 'hyperion_search_log_';

    /** Response metadata core's page cache plugin reads before it touches headers and the vary cookie. */
    private const NOT_CACHEABLE = 'NotCacheable';

    /**
     * @param RawFactory $rawFactory
     * @param QueryFactory $queryFactory
     * @param StoreManagerInterface $storeManager
     * @param CacheInterface $cache
     * @param ClientAddress $clientAddress
     * @param FormKeyValidator $formKeyValidator
     * @param RequestContext $requestContext
     * @param HttpResponse $response The response the front controller sends.
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly RawFactory $rawFactory,
        private readonly QueryFactory $queryFactory,
        private readonly StoreManagerInterface $storeManager,
        private readonly CacheInterface $cache,
        private readonly ClientAddress $clientAddress,
        private readonly FormKeyValidator $formKeyValidator,
        private readonly RequestContext $requestContext,
        private readonly HttpResponse $response,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Count the posted term once per client, store and dedupe window.
     *
     * @return Raw
     */
    public function execute(): Raw
    {
        try {
            $query = $this->queryFactory->get();
            if (!$query instanceof Query) {
                $this->logger->warning(
                    'Hyperion search popularity not counted: the search query factory returned '
                    . get_debug_type($query) . ', which has no popularity to save.'
                );
                return $this->answer(self::STATUS_COUNTED);
            }
            $storeId = (int) $this->storeManager->getStore()->getId();
            $query->setStoreId($storeId);
            $queryText = (string) $query->getQueryText();
            if ($queryText === '' || $query->isQueryTextShort()) {
                return $this->answer(self::STATUS_COUNTED);
            }

            $key = $this->dedupeKey($storeId, $queryText);
            // A miss answers false although the interface documents a string; the stored marker is '1'.
            if ((string) $this->cache->load($key) !== '') {
                return $this->answer(self::STATUS_COUNTED);
            }

            $hadRow = (bool) $query->getId();
            $query->saveIncrementalPopularity();
            if ($hadRow) {
                $query->saveNumResults((int) $query->getNumResults());
            }
            $this->cache->save('1', $key, [], self::DEDUPE_LIFETIME);

            return $this->answer(self::STATUS_COUNTED);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion search popularity not saved: ' . $e->getMessage());
            return $this->answer(self::STATUS_FAILED);
        }
    }

    /**
     * The form key decides, also for a request that carries
     * `X-Requested-With` (core would accept that one without a key).
     *
     * @param RequestInterface $request
     * @return bool|null
     */
    public function validateForCsrf(RequestInterface $request): ?bool
    {
        return $this->formKeyValidator->validate($request);
    }

    /**
     * A refused form key: 422, private, nothing written, no session message.
     *
     * The refusal comes before the action, so the context plugins that run
     * with it never filled the HTTP context; the response is flagged
     * `NotCacheable` so core's page cache plugin neither rewrites the headers
     * nor deletes the request's `X-Magento-Vary` cookie.
     *
     * @param RequestInterface $request
     * @return InvalidRequestException|null
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function createCsrfValidationException(RequestInterface $request): ?InvalidRequestException
    {
        $this->response->setMetadata(self::NOT_CACHEABLE, true);

        return new InvalidRequestException($this->answer(self::STATUS_INVALID_FORM_KEY), []);
    }

    /**
     * One dedupe key per client address, store and normalized term.
     *
     * @param int $storeId
     * @param string $queryText
     * @return string
     */
    private function dedupeKey(int $storeId, string $queryText): string
    {
        $term = mb_strtolower(trim((string) preg_replace('/\s+/u', ' ', $queryText)));

        return self::CACHE_PREFIX . hash('xxh3', $this->clientAddress->get() . '|' . $storeId . '|' . $term);
    }

    /**
     * An empty answer that no shared cache stores and no crawler indexes.
     *
     * @param int $status
     * @return Raw
     */
    private function answer(int $status): Raw
    {
        $result = $this->rawFactory->create();
        $result->setHttpResponseCode($status);
        $result->setHeader('Cache-Control', 'private, no-store', true);
        $result->setHeader('X-Robots-Tag', 'noindex', true);
        $result->setContents('');
        // A private answer leaves the X-Magento-Vary cookie of the request as it is.
        $this->requestContext->markFragmentResponse();

        return $result;
    }
}
