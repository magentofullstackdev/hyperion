<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Observer\Gtm;

use Magento\Framework\DataObject;
use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magentofullstackdev\HyperionCore\Model\Gtm\EventRecord;
use Magentofullstackdev\HyperionCore\Model\Gtm\PendingEvents;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use Psr\Log\LoggerInterface;

/**
 * `hyperion_header_state_render_after` (storefront): appends the analytics
 * events queued in the session (`Model\Gtm\PendingEvents`) to the header
 * state answer as one out of band part for `#hyperion-gtag-events`.
 *
 * The header state answer is private and requested once per page view, so it
 * is the only reader of the queue: no page template and no cached block ever
 * reads it. An empty queue costs one session read and writes nothing. While
 * no Google tag runs the queue is emptied without markup (the page has no
 * sink for it).
 *
 * @internal
 */
class AppendPendingEvents implements ObserverInterface
{
    /**
     * @param PendingEvents $pendingEvents
     * @param EventRecord $eventRecord
     * @param GoogleGtag $gtag
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly PendingEvents $pendingEvents,
        private readonly EventRecord $eventRecord,
        private readonly GoogleGtag $gtag,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Appends the queued records to the transport's `additional_html`.
     *
     * @param Observer $observer
     * @return void
     */
    public function execute(Observer $observer): void
    {
        try {
            $transport = $observer->getEvent()->getData('transport');
            if (!$transport instanceof DataObject) {
                return;
            }
            $records = $this->pendingEvents->pull();
            if ($records === [] || !$this->gtag->isEnabled()) {
                return;
            }
            $html = $this->eventRecord->renderOutOfBand($records);
            if ($html === '') {
                return;
            }
            $current = $transport->getData('additional_html');
            $transport->setData('additional_html', (is_string($current) ? $current : '') . $html);
        } catch (\Throwable $e) {
            $this->logger->error(
                'Hyperion AppendPendingEvents: the queued analytics events are dropped -- ' . $e->getMessage(),
                ['exception' => $e]
            );
        }
    }
}
