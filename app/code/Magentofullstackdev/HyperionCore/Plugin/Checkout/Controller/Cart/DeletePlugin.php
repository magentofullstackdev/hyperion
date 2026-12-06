<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Checkout\Controller\Cart;

use Magento\Checkout\Controller\Cart\Delete;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Data\Form\FormKey\Validator as FormKeyValidator;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Gtm\EventRecord;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use Psr\Log\LoggerInterface;

/**
 * HTMX response for POST /checkout/cart/delete/id/<item>. Used by the cart
 * page "Remove" buttons and by the mini-cart drawer. See
 * AbstractCartMutationPlugin.
 *
 * While analytics is on, an htmx removal also carries the GA4
 * `remove_from_cart` record of the line (out of band into
 * `#hyperion-gtag-events`). The line is read before the action runs, because
 * it is gone afterwards; the record is printed only when the removal
 * succeeded and the line really left the quote.
 *
 * @internal
 */
class DeletePlugin extends AbstractCartMutationPlugin implements ResetAfterRequestInterface
{
    private const HTMX_HEADER = 'HX-Request';
    private const EVENT_REMOVE_FROM_CART = 'remove_from_cart';

    /**
     * The line this request names and its `remove_from_cart` payload, kept from before the action.
     *
     * @var array{id: int, payload: array<string, mixed>}|null
     */
    private ?array $removal = null;

    /**
     * @param HttpRequest $request
     * @param RawFactory $resultRawFactory
     * @param CacheHeadersInterface $cacheHeaders
     * @param MessageCollector $messageCollector
     * @param NotificationRendererInterface $notificationRenderer
     * @param FragmentRendererInterface $fragmentRenderer
     * @param ActionResponse $actionResponse
     * @param FormKeyValidator|null $formKeyValidator
     * @param CheckoutSession $checkoutSession
     * @param GoogleGtag $gtag
     * @param EventRecord $eventRecord
     * @param LoggerInterface $logger
     */
    public function __construct(
        HttpRequest $request,
        RawFactory $resultRawFactory,
        CacheHeadersInterface $cacheHeaders,
        MessageCollector $messageCollector,
        NotificationRendererInterface $notificationRenderer,
        FragmentRendererInterface $fragmentRenderer,
        ActionResponse $actionResponse,
        ?FormKeyValidator $formKeyValidator,
        private readonly CheckoutSession $checkoutSession,
        private readonly GoogleGtag $gtag,
        private readonly EventRecord $eventRecord,
        private readonly LoggerInterface $logger
    ) {
        parent::__construct(
            $request,
            $resultRawFactory,
            $cacheHeaders,
            $messageCollector,
            $notificationRenderer,
            $fragmentRenderer,
            $actionResponse,
            $formKeyValidator
        );
    }

    /**
     * Keep the `remove_from_cart` payload of the line the request names (the `id` parameter, as core reads it).
     *
     * @param Delete $subject
     * @return null
     */
    public function beforeExecute(Delete $subject)
    {
        $this->removal = null;
        try {
            $request = $subject->getRequest();
            if (!$request instanceof HttpRequest || !$request->getHeader(self::HTMX_HEADER)) {
                return null;
            }
            $id = (int) $request->getParam('id');
            if ($id <= 0 || !$this->gtag->isEnabled()) {
                return null;
            }
            $item = $this->checkoutSession->getQuote()->getItemById($id);
            if ($item instanceof QuoteItem && !$item->isDeleted()) {
                $this->removal = [
                    'id' => $id,
                    'payload' => $this->gtag->removeFromCart($item, (float) $item->getQty()),
                ];
            }
        } catch (\Throwable $e) {
            $this->removal = null;
            $this->logger->warning(self::class . ': the remove_from_cart event was not built -- ' . $e->getMessage());
        }

        return null;
    }

    /**
     * The htmx answer of the removal; the kept line is given to this answer only.
     *
     * @param Delete $subject
     * @param mixed $result
     * @return mixed
     */
    public function afterExecute(Delete $subject, $result)
    {
        try {
            return $this->transform($result);
        } finally {
            $this->removal = null;
        }
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->removal = null;
    }

    /**
     * @inheritDoc
     */
    protected function actionName(): string
    {
        return ActionResponse::ACTION_CART_DELETE;
    }

    /**
     * The `remove_from_cart` record of the line, when the removal succeeded and the line left the quote.
     *
     * @param bool $succeeded
     * @return string
     */
    protected function extraOutOfBandHtml(bool $succeeded): string
    {
        $removal = $this->removal;
        $this->removal = null;
        if ($removal === null || !$succeeded) {
            return '';
        }
        try {
            $item = $this->checkoutSession->getQuote()->getItemById($removal['id']);
            if ($item instanceof QuoteItem && !$item->isDeleted()) {
                return '';
            }

            return $this->eventRecord->renderOutOfBand([
                ['name' => self::EVENT_REMOVE_FROM_CART, 'payload' => $removal['payload']],
            ]);
        } catch (\Throwable $e) {
            $this->logger->warning(
                self::class . ': the remove_from_cart record was not rendered -- ' . $e->getMessage()
            );

            return '';
        }
    }
}
