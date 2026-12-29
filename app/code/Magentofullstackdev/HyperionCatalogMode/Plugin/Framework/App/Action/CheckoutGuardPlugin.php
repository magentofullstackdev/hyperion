<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Plugin\Framework\App\Action;

use Magento\Customer\Model\Session as CustomerSession;
use Magento\Customer\Model\Url as CustomerUrl;
use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Message\ManagerInterface as MessageManager;
use Magento\Framework\UrlInterface;
use Magentofullstackdev\HyperionCore\Model\Purchase\Availability;
use Psr\Log\LoggerInterface;

/**
 * Keeps restricted visitors out of the cart and checkout routes.
 *
 * Hidden buttons are not a guard: a bookmarked cart URL, a reorder link
 * or a hand-made POST to checkout/cart/add would still work. This plugin
 * answers those requests with a redirect to the login page (guests) or
 * the account dashboard (customers of a group that may not buy) and an
 * error message. HTMX requests get the redirect as an HX-Redirect header
 * so the browser navigates instead of swapping the login page into a toast.
 *
 * An around plugin must honor the return type the wrapped action declares,
 * or the shopper gets a TypeError instead of the redirect. The answer is a
 * Raw result where the action allows it (the Hyperion fragment controllers
 * declare `execute(): Raw`, most core actions nothing), else a Redirect
 * result (`Page|Redirect`), else the HTTP response itself (gateway actions
 * that declare `ResponseInterface`). An action declared `void` drops what a
 * plugin returns, so the redirect is written to the response for it as well.
 *
 * @internal The class is not public; its `guardedRoutes` argument is (see the constructor).
 */
class CheckoutGuardPlugin
{
    private const HTMX_HEADER = 'HX-Request';

    /**
     * @api
     * @param Availability $availability
     * @param HttpRequest $request
     * @param CustomerSession $customerSession
     * @param CustomerUrl $customerUrl
     * @param UrlInterface $urlBuilder
     * @param MessageManager $messageManager
     * @param RawFactory $rawFactory
     * @param RedirectFactory $redirectFactory
     * @param HttpResponse $response
     * @param LoggerInterface $logger
     * @param string[] $guardedRoutes full action names or prefixes of whole segments (route, route_controller)
     */
    public function __construct(
        private readonly Availability $availability,
        private readonly HttpRequest $request,
        private readonly CustomerSession $customerSession,
        private readonly CustomerUrl $customerUrl,
        private readonly UrlInterface $urlBuilder,
        private readonly MessageManager $messageManager,
        private readonly RawFactory $rawFactory,
        private readonly RedirectFactory $redirectFactory,
        private readonly HttpResponse $response,
        private readonly LoggerInterface $logger,
        private readonly array $guardedRoutes = []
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
        // Only the policy is fail-open. The action itself runs outside the
        // try block: an exception thrown by the controller or by a later
        // plugin must propagate as it is, never trigger a second execution.
        $blocked = $this->blockedResponse($subject);
        if ($blocked !== null) {
            return $blocked;
        }

        return $proceed();
    }

    /**
     * The redirect answer for a restricted visitor on a guarded route, null
     * when the request may proceed (not guarded, allowed, or the check failed).
     *
     * @param ActionInterface $subject
     * @return Raw|Redirect|HttpResponse|null
     */
    private function blockedResponse(ActionInterface $subject): Raw|Redirect|HttpResponse|null
    {
        try {
            if (!$this->isGuardedRoute() || $this->availability->canPurchase()) {
                return null;
            }

            $this->messageManager->addErrorMessage($this->availability->getMessage());
            $target = $this->customerSession->isLoggedIn()
                ? $this->urlBuilder->getUrl('customer/account')
                : $this->customerUrl->getLoginUrl();

            return $this->answer($subject, $target);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion catalog mode guard skipped: ' . $e->getMessage());
            return null;
        }
    }

    /**
     * The redirect in the form the action may return.
     *
     * @param ActionInterface $subject
     * @param string $target
     * @return Raw|Redirect|HttpResponse
     */
    private function answer(ActionInterface $subject, string $target): Raw|Redirect|HttpResponse
    {
        [$code, $header] = $this->request->getHeader(self::HTMX_HEADER) ? [403, 'HX-Redirect'] : [302, 'Location'];
        $types = $this->declaredReturnTypes($subject);

        if ($types === [] || $this->accepts($types, Raw::class)) {
            return $this->rawFactory->create()
                ->setContents('')
                ->setHttpResponseCode($code)
                ->setHeader($header, $target, true);
        }
        if ($this->accepts($types, Redirect::class)) {
            return $this->redirectFactory->create()->setUrl($target);
        }
        $this->response->setHttpResponseCode($code);
        $this->response->setHeader($header, $target, true);

        return $this->response;
    }

    /**
     * The class names (or `void`, `mixed`) `execute()` of the action declares, none without a declaration.
     *
     * @param ActionInterface $subject
     * @return string[]
     */
    private function declaredReturnTypes(ActionInterface $subject): array
    {
        $type = (new \ReflectionMethod($subject, 'execute'))->getReturnType();
        $types = $type instanceof \ReflectionUnionType ? $type->getTypes() : [$type];

        return array_values(array_map(
            static fn (\ReflectionNamedType $named): string => $named->getName(),
            array_filter($types, static fn ($named): bool => $named instanceof \ReflectionNamedType)
        ));
    }

    /**
     * Whether a value of the class satisfies one of the declared types.
     *
     * @param string[] $types
     * @param string $class
     * @return bool
     */
    private function accepts(array $types, string $class): bool
    {
        foreach ($types as $type) {
            if (in_array($type, ['mixed', 'object'], true) || is_a($class, $type, true)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Compared in lower case: the router keeps the controller and action segments
     * as the URL typed them (`/wishlist/Index/cart` dispatches `wishlist_Index_cart`).
     *
     * @return bool
     */
    private function isGuardedRoute(): bool
    {
        $fullAction = strtolower((string) $this->request->getFullActionName());
        if ($fullAction === '') {
            return false;
        }
        foreach ($this->guardedRoutes as $prefix) {
            $prefix = strtolower(trim((string) $prefix));
            if ($prefix !== '' && ($fullAction === $prefix || str_starts_with($fullAction, $prefix . '_'))) {
                return true;
            }
        }

        return false;
    }
}
