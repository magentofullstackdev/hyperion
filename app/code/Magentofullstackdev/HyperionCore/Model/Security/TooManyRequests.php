<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Security;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Escaper;
use Magento\Framework\Locale\ResolverInterface as LocaleResolver;
use Magento\Framework\UrlInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;

/**
 * The answer of a rate limited request: HTTP 429, Retry-After of one window,
 * never cached (a shared cache must not serve the refusal to other clients)
 * and never indexed. A Raw result, because the Hyperion fragment controllers
 * declare `execute(): Raw` and an around plugin must honor that type.
 *
 * A page route opened by a browser (the search results, a filtered category)
 * gets a minimal HTML document: a heading, the wait time and a link to the
 * home page, no stylesheet and no script, so the refusal costs nothing to
 * build. Fragment routes (`hyperion_*`), htmx and XMLHttpRequest calls keep
 * the plain text body: htmx does not swap a 429, and a script only reads the
 * status.
 *
 * @internal
 */
class TooManyRequests
{
    private const FRAGMENT_ROUTE_PREFIX = 'hyperion_';

    /**
     * @param RawFactory $rawFactory
     * @param RequestContext $requestContext
     * @param HttpRequest $request
     * @param Escaper $escaper
     * @param UrlInterface $url
     * @param LocaleResolver $localeResolver
     */
    public function __construct(
        private readonly RawFactory $rawFactory,
        private readonly RequestContext $requestContext,
        private readonly HttpRequest $request,
        private readonly Escaper $escaper,
        private readonly UrlInterface $url,
        private readonly LocaleResolver $localeResolver
    ) {
    }

    /**
     * The 429 answer for the current request.
     *
     * @return Raw
     */
    public function create(): Raw
    {
        /** @var Raw $result */
        $result = $this->rawFactory->create();
        $result->setHttpResponseCode(429);
        $result->setHeader('Retry-After', (string) RateLimiter::WINDOW_SECONDS, true);
        $result->setHeader('Cache-Control', 'private, no-store', true);
        $result->setHeader('X-Robots-Tag', 'noindex, nofollow', true);

        if ($this->isPageRequest()) {
            $result->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
            $result->setContents($this->renderPage());
        } else {
            $result->setHeader('Content-Type', 'text/plain; charset=UTF-8', true);
            $result->setContents('Too Many Requests');
        }

        return $result;
    }

    /**
     * Whether a browser asked for a page (not a fragment, an htmx or a script request).
     *
     * @return bool
     */
    private function isPageRequest(): bool
    {
        if ($this->requestContext->isHtmx() || $this->request->isXmlHttpRequest()) {
            return false;
        }

        return !str_starts_with((string) $this->request->getFullActionName(), self::FRAGMENT_ROUTE_PREFIX);
    }

    /**
     * The minimal error document of a page route.
     *
     * @return string
     */
    private function renderPage(): string
    {
        $title = $this->escaper->escapeHtml((string) __('Too many requests'));
        $lang = str_replace('_', '-', (string) $this->localeResolver->getLocale());

        return implode("\n", [
            '<!doctype html>',
            '<html lang="' . $this->escaper->escapeHtmlAttr($lang !== '' ? $lang : 'en') . '">',
            '<head>',
            '<meta charset="utf-8">',
            '<meta name="viewport" content="width=device-width, initial-scale=1">',
            '<meta name="robots" content="noindex, nofollow">',
            '<title>' . $title . '</title>',
            '</head>',
            '<body>',
            '<main>',
            '<h1>' . $title . '</h1>',
            '<p>' . $this->escaper->escapeHtml((string) __(
                'You sent too many requests in a short time. Please wait %1 seconds and try again.',
                RateLimiter::WINDOW_SECONDS
            )) . '</p>',
            '<p><a href="' . $this->escaper->escapeUrl($this->url->getBaseUrl()) . '">'
                . $this->escaper->escapeHtml((string) __('Go to the home page')) . '</a></p>',
            '</main>',
            '</body>',
            '</html>',
        ]);
    }
}
