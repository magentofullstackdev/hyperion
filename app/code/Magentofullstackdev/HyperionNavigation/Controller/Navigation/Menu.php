<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionNavigation\Controller\Navigation;

use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentLayoutFactory;
use Magentofullstackdev\HyperionNavigation\Model\Menu\SourceInterface;
use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\DataObject\IdentityInterface;
use Magento\Framework\View\Element\AbstractBlock;
use Psr\Log\LoggerInterface;

/**
 * GET /hyperion/navigation/menu: the top navigation as a public fragment.
 *
 * The device is a path parameter of the address: no parameter (or
 * `device/desktop/`) serves the desktop tree, `device/mobile/` the drawer
 * tree (GET /hyperion/navigation/menu/device/mobile/). Being part of the
 * address, it is part of the edge cache key. Any other value answers 404,
 * private and empty, so no address outside the two is ever stored.
 *
 * Session-agnostic, so it is served with `Cache-Control: public,
 * s-maxage=<ttl>` (see CacheHeaders::applyPublic) and cached by Varnish
 * independently of the pages that include it. Pages embed it through
 * Magentofullstackdev\HyperionCore\Block\EsiFragment: an `<esi:include>` when
 * the edge advertises ESI, an inline render otherwise.
 *
 * The response carries the menu block's cache identities as
 * `X-Magento-Tags` (cat_c, cat_c_<id>, ...), so a category save purges the
 * cached fragment through the same BAN path as full pages.
 *
 * The route is whitelisted in HyperionCore's PublicRouteRegistry, which
 * stops PHP's session cache limiter from adding no-cache headers.
 *
 * The block comes from the fragment layout of its handle (FragmentLayoutFactory):
 * no `default`, no page layout.
 */
class Menu implements HttpGetActionInterface
{
    public const TTL_SECONDS = 3600;

    private const HANDLE = 'hyperion_navigation_menu';
    private const BLOCK = 'hyperion.navigation.menu';

    /**
     * The request parameter naming the device of the tree.
     */
    public const PARAM_DEVICE = 'device';

    /**
     * @param FragmentLayoutFactory $fragmentLayoutFactory
     * @param RawFactory $rawFactory
     * @param CacheHeaders $cacheHeaders
     * @param LoggerInterface $logger
     * @param RequestInterface $request
     */
    public function __construct(
        private readonly FragmentLayoutFactory $fragmentLayoutFactory,
        private readonly RawFactory $rawFactory,
        private readonly CacheHeaders $cacheHeaders,
        private readonly LoggerInterface $logger,
        private readonly RequestInterface $request
    ) {
    }

    /**
     * @return Raw
     */
    public function execute(): Raw
    {
        $response = $this->rawFactory->create();
        $response->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
        $response->setHeader('X-Hyperion-Fragment', 'navigation-menu', true);

        $device = $this->getDevice();
        if ($device === null) {
            return $this->cacheHeaders->applyPrivate($response->setHttpResponseCode(404)->setContents(''));
        }

        try {
            $block = $this->fragmentLayoutFactory->get(self::HANDLE)->getBlock(self::BLOCK);
            if (!$block instanceof AbstractBlock) {
                $this->logger->warning('Hyperion Navigation\Menu: block ' . self::BLOCK . ' not found in layout.');
                return $this->cacheHeaders->applyPrivate($response->setContents(''));
            }

            // Set before the render: the device is part of the block cache key.
            $block->setData('device', $device);
            $html = (string) $block->toHtml();

            if ($block instanceof IdentityInterface) {
                $tags = array_values(array_unique(array_filter($block->getIdentities(), 'is_string')));
                if ($tags !== []) {
                    $response->setHeader('X-Magento-Tags', implode(',', $tags), true);
                }
            }

            $response->setHttpResponseCode(200)->setContents($html);
            return $this->cacheHeaders->applyPublic($response, self::TTL_SECONDS);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Navigation\Menu: rendering failed', ['exception' => $e]);
            return $this->cacheHeaders->applyPrivate($response->setHttpResponseCode(500)->setContents(''));
        }
    }

    /**
     * The device of the address: desktop without a parameter, null for a value that is not a known device.
     */
    private function getDevice(): ?string
    {
        return match ($this->request->getParam(self::PARAM_DEVICE)) {
            null, SourceInterface::DEVICE_DESKTOP => SourceInterface::DEVICE_DESKTOP,
            SourceInterface::DEVICE_MOBILE => SourceInterface::DEVICE_MOBILE,
            default => null,
        };
    }
}
