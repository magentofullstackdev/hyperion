<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Gtm;

use Magento\Framework\Escaper;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use Psr\Log\LoggerInterface;

/**
 * The markup of an analytics event record read by `<hyperion-gtag>`: a hidden
 * span with `data-hyperion-gtag-event` (the GA4 event name) and
 * `data-hyperion-gtag-payload` (the JSON of `GoogleGtag::toJson()`).
 *
 * Records are attributes, never script elements: htmx runs with
 * `allowScriptTags` off and drops scripts from swapped content. An htmx
 * answer delivers its records out of band into `#hyperion-gtag-events` with
 * `beforeend`, so a record the element has not read yet is never replaced.
 *
 * @api
 */
class EventRecord
{
    public const SINK_ID = 'hyperion-gtag-events';

    private const NAME_PATTERN = '/^[a-z][a-z0-9_]{0,39}$/D';

    /**
     * @param GoogleGtag $gtag
     * @param Escaper $escaper
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly GoogleGtag $gtag,
        private readonly Escaper $escaper,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * One record; `''` for a name GA4 would refuse or a payload that cannot be encoded (both logged).
     *
     * @param string $name lowercase letters, digits and underscores, starting with a letter, at most 40
     * @param array<string, mixed> $payload
     * @return string
     */
    public function render(string $name, array $payload): string
    {
        if (preg_match(self::NAME_PATTERN, $name) !== 1) {
            $this->logger->warning(sprintf(
                'Hyperion EventRecord: the event name "%s" is not a valid GA4 event name, the record is dropped.',
                substr($name, 0, 60)
            ));

            return '';
        }
        $json = $this->gtag->toJson($payload);
        if ($json === '') {
            $this->logger->warning(sprintf(
                'Hyperion EventRecord: the payload of %s cannot be encoded, the record is dropped.',
                $name
            ));

            return '';
        }

        return '<span data-hyperion-gtag-event="' . $this->escaper->escapeHtmlAttr($name)
            . '" data-hyperion-gtag-payload="' . $this->escaper->escapeHtmlAttr($json)
            . '" hidden></span>';
    }

    /**
     * The records as one out of band part appended to `#hyperion-gtag-events`; `''` when none renders.
     *
     * @param array<int, array{name: string, payload: array<string, mixed>}> $records
     * @return string
     */
    public function renderOutOfBand(array $records): string
    {
        $html = '';
        foreach ($records as $record) {
            $html .= $this->render($record['name'], $record['payload']);
        }
        if ($html === '') {
            return '';
        }

        return '<div id="' . self::SINK_ID . '" hx-swap-oob="beforeend">' . $html . '</div>';
    }
}
