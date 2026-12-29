<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Gtm;

use Magento\Csp\Api\PolicyCollectorInterface;
use Magento\Csp\Model\Policy\FetchPolicy;
use Magento\Framework\App\Area;
use Magento\Framework\App\State;
use Magentofullstackdev\HyperionCore\Model\Gtm\Config\Backend\ScriptOrigin;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use Psr\Log\LoggerInterface;

/**
 * Content Security Policy of a custom Tag Manager script origin (a server-side
 * tagging domain, `hyperion/gtm/script_origin`): `script-src` and
 * `connect-src`, and `frame-src` while the `<noscript>` container frame is
 * printed. The Google hosts themselves are in `etc/csp_whitelist.xml`.
 *
 * Registered in the `collectors` of `Magento\Csp\Model\CompositePolicyCollector`
 * (`etc/di.xml`, the scope where Magento_Csp declares that array). The policy is
 * computed from the configuration of the current store every time the header
 * is rendered, so it is part of every storefront response: a page rendered now,
 * a page served from the built-in full page cache (which computes the header
 * again without rendering anything) and an uncacheable page alike. The admin
 * policy is never changed.
 *
 * Nothing is added while the container mode is off (disabled or no valid
 * container id) or while the origin is Google's own (empty, invalid or the
 * default origin all read as `ScriptOrigin::DEFAULT_ORIGIN`).
 *
 * The class implements a Magento_Csp interface, so the code of that module must
 * be installed for `setup:di:compile` to load it; Magento_Theme and
 * Magento_Checkout, both required by this module, require Magento_Csp.
 *
 * @internal
 */
class CspPolicyCollector implements PolicyCollectorInterface
{
    /**
     * @param State $appState
     * @param GoogleGtag $gtag
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly State $appState,
        private readonly GoogleGtag $gtag,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Add the custom script origin to the storefront policies; the composite collector merges them by directive.
     *
     * @param array $defaultPolicies
     * @return array
     */
    public function collect(array $defaultPolicies = []): array
    {
        try {
            if ($this->appState->getAreaCode() !== Area::AREA_FRONTEND || !$this->gtag->isContainerEnabled()) {
                return $defaultPolicies;
            }
            $origin = $this->gtag->getScriptOrigin();
            if ($origin === '' || $origin === ScriptOrigin::DEFAULT_ORIGIN) {
                return $defaultPolicies;
            }
            $directives = ['script-src', 'connect-src'];
            if ($this->gtag->isNoscriptIframeEnabled()) {
                $directives[] = 'frame-src';
            }
            $policies = $defaultPolicies;
            foreach ($directives as $directive) {
                $policies[] = new FetchPolicy($directive, false, [$origin]);
            }

            return $policies;
        } catch (\Throwable $e) {
            $this->logger->error(
                self::class . ': the Tag Manager script origin was not added to the Content Security Policy -- '
                . $e->getMessage()
            );

            return $defaultPolicies;
        }
    }
}
