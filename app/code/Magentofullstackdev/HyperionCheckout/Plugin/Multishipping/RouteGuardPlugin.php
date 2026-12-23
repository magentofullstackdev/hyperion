<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Plugin\Multishipping;

use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\Area;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Component\ComponentRegistrar;
use Magento\Framework\Component\ComponentRegistrarInterface;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Message\ManagerInterface as MessageManager;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Design\Fallback\RulePool;
use Magento\Framework\View\Design\FileResolution\Fallback\ResolverInterface;
use Magento\Framework\View\DesignInterface;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use Psr\Log\LoggerInterface;

/**
 * Sends the shopper from the multiple address checkout back to the cart on a Hyperion theme.
 *
 * The Hyperion theme ships no `Magento_Multishipping` templates, so core's multiple
 * address pages would render unstyled Luma markup that needs RequireJS. On a store view
 * whose theme is Hyperion or one of its children, every `multishipping_*` action answers
 * a redirect to the cart with a notice instead. A theme in the chain that ships its own
 * `Magento_Multishipping::checkout/addresses.phtml` lifts the guard (checked once per
 * request through the template fallback); any other theme keeps core's behavior.
 * `Magento_Multishipping` is optional: nothing here names one of its classes.
 *
 * Shape of the catalog mode route guard: the policy is evaluated in a fail-open try block,
 * the action runs at most once, outside it. Declared after that guard (sortOrder), so a
 * visitor who may not buy gets the catalog mode answer.
 *
 * The answer is a Redirect result: every action this matches is a core multiple address
 * controller, whose `execute()` declares no return type, or `void` for one of them; an
 * interceptor of a `void` action drops the result, so the response carries the redirect too.
 */
class RouteGuardPlugin implements ResetAfterRequestInterface
{
    private const ROUTE_PREFIX = 'multishipping_';
    private const MODULE = 'Magento_Multishipping';
    private const PROBE_TEMPLATE = 'checkout/addresses.phtml';

    /** @var bool|null whether the theme chain ships the multiple address templates, per request */
    private ?bool $themeShipsTemplates = null;

    /**
     * @param HttpRequest $request
     * @param HttpResponse $response
     * @param ThemeScope $themeScope
     * @param DesignInterface $design
     * @param ResolverInterface $fallbackResolver
     * @param ComponentRegistrarInterface $componentRegistrar
     * @param MessageManager $messageManager
     * @param RedirectFactory $redirectFactory
     * @param UrlInterface $urlBuilder
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly HttpRequest $request,
        private readonly HttpResponse $response,
        private readonly ThemeScope $themeScope,
        private readonly DesignInterface $design,
        private readonly ResolverInterface $fallbackResolver,
        private readonly ComponentRegistrarInterface $componentRegistrar,
        private readonly MessageManager $messageManager,
        private readonly RedirectFactory $redirectFactory,
        private readonly UrlInterface $urlBuilder,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @param ActionInterface $subject
     * @param callable $proceed
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function aroundExecute(ActionInterface $subject, callable $proceed): mixed
    {
        $redirect = $this->blockedResult();
        if ($redirect !== null) {
            return $redirect;
        }

        return $proceed();
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->themeShipsTemplates = null;
    }

    /**
     * The redirect to the cart for a multiple address action on a Hyperion theme, null
     * when the request may proceed (another route or theme, or the check failed).
     *
     * @return Redirect|null
     */
    private function blockedResult(): ?Redirect
    {
        try {
            // The router keeps the segments as the URL typed them.
            $fullAction = strtolower((string) $this->request->getFullActionName());
            if (!str_starts_with($fullAction, self::ROUTE_PREFIX)
                || !$this->themeScope->isHyperionActive()
                || $this->themeShipsTemplates()
            ) {
                return null;
            }

            $this->messageManager->addNoticeMessage(
                (string) __('Shipping to multiple addresses is not available in this store.')
            );
            $url = $this->urlBuilder->getUrl('checkout/cart');
            $this->response->setRedirect($url);

            return $this->redirectFactory->create()->setUrl($url);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion multiple address guard skipped: ' . $e->getMessage());
            return null;
        }
    }

    /**
     * True when the probe template resolves to a theme of the chain, not to the module.
     *
     * @return bool
     */
    private function themeShipsTemplates(): bool
    {
        if ($this->themeShipsTemplates === null) {
            $file = $this->fallbackResolver->resolve(
                RulePool::TYPE_TEMPLATE_FILE,
                self::PROBE_TEMPLATE,
                Area::AREA_FRONTEND,
                $this->design->getDesignTheme(),
                null,
                self::MODULE
            );
            $moduleDir = $this->componentRegistrar->getPath(ComponentRegistrar::MODULE, self::MODULE);
            $fromModule = $moduleDir !== null && is_string($file)
                && str_starts_with($this->normalize($file), $this->normalize($moduleDir) . '/');
            $this->themeShipsTemplates = is_string($file) && $file !== '' && !$fromModule;
        }

        return $this->themeShipsTemplates;
    }

    /**
     * @param string $path
     * @return string
     */
    private function normalize(string $path): string
    {
        return rtrim(str_replace('\\', '/', $path), '/');
    }
}
