<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Cart;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Escaper;
use Magento\Framework\Locale\ResolverInterface as LocaleResolver;
use Magentofullstackdev\HyperionCheckout\ViewModel\CartData;
use Psr\Log\LoggerInterface;

/**
 * The status line of the cart page: one sentence that states the result of
 * a cart action ("Cart updated: 3 items, subtotal $118.00."), for screen
 * reader users whose focus stays where it was.
 *
 * The page prints the line once, empty, outside the swapped cart section
 * (`p#hyperion-cart-status[role=status]`, theme template
 * `Magento_Checkout::cart/status.phtml`). Every htmx answer of a cart action
 * appends this out of band copy (`hx-swap-oob="innerHTML"`): the element of
 * the page stays and only its text changes, so the change is announced.
 *
 * The sentence holds session data: it is built only here, while the private
 * answer of the action is assembled, never in a block of the page.
 *
 * Only an answer for the cart page carries it (the request's `HX-Target` is
 * the cart section or the coupon form): the mini-cart drawer posts the same
 * actions from any page, and an out of band element without a target in
 * the page is an htmx error.
 *
 * An answer that reports a failure empties the line: the error toast is the
 * one announcement of the refusal.
 */
class StatusLine
{
    public const ELEMENT_ID = 'hyperion-cart-status';

    private const TARGET_HEADER = 'HX-Target';
    private const CART_PAGE_TARGETS = ['hyperion-cart-items', 'hyperion-coupon-form'];
    private const PLURAL_PATTERN = '{0,plural,one{one} few{few} many{many} other{other}}';

    /**
     * @param HttpRequest $request
     * @param CartData $cartData
     * @param Escaper $escaper
     * @param LocaleResolver $localeResolver
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly HttpRequest $request,
        private readonly CartData $cartData,
        private readonly Escaper $escaper,
        private readonly LocaleResolver $localeResolver,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The out of band copy of the line for the answer being built, '' when
     * the answer is not for the cart page.
     *
     * @param bool $hasError Whether the answer reports a failure (the line is emptied).
     * @param bool $withRates Add the number of shipping rates (the answer of an estimate).
     * @param bool $withTotal Add the order total (an estimate, a discount code).
     * @return string
     */
    public function render(bool $hasError, bool $withRates = false, bool $withTotal = false): string
    {
        if (!$this->isForCartPage()) {
            return '';
        }

        try {
            $text = $hasError ? '' : $this->sentence($withRates, $withTotal);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion cart status line: the sentence failed -- ' . $e->getMessage(), [
                'exception' => $e,
            ]);
            $text = '';
        }

        return '<p id="' . self::ELEMENT_ID . '" hx-swap-oob="innerHTML">'
            . $this->escaper->escapeHtml($text)
            . '</p>';
    }

    /**
     * The sentence for the quote as it is now: the count and the subtotal,
     * then what was asked, then the reasons that keep the cart from the
     * checkout. Empty when the quote could not be read.
     *
     * @param bool $withRates
     * @param bool $withTotal
     * @return string
     */
    public function sentence(bool $withRates = false, bool $withTotal = false): string
    {
        $count = $this->cartData->getItemCount();
        if ($this->cartData->hasLoadFailure()) {
            return '';
        }
        if ($count <= 0) {
            return (string) __('Your cart is empty.');
        }

        $parts = [(string) __(
            'Cart updated: %1, subtotal %2.',
            $this->countText($count),
            $this->cartData->getFormattedSubtotal()
        )];
        if ($withRates && $this->cartData->getEstimateOutcome() !== CartData::ESTIMATE_OUTCOME_NONE) {
            $available = array_filter(
                $this->cartData->getShippingRates(),
                static fn (array $rate): bool => $rate['available']
            );
            $parts[] = (string) __('Shipping rates available: %1.', count($available));
        }
        if ($withTotal) {
            $parts[] = (string) __('Order total: %1.', $this->cartData->getFormattedGrandTotal());
        }
        foreach ($this->cartData->getCheckoutBlocker()['messages'] ?? [] as $reason) {
            $parts[] = (string) $reason;
        }

        return trim(implode(' ', array_filter($parts, static fn (string $part): bool => trim($part) !== '')));
    }

    /**
     * Whether the request was sent by the cart page itself.
     *
     * @return bool
     */
    private function isForCartPage(): bool
    {
        $target = $this->request->getHeader(self::TARGET_HEADER);

        return is_string($target) && in_array(trim($target), self::CART_PAGE_TARGETS, true);
    }

    /**
     * The count with its noun, through the rows the sidebars use: one and
     * other always, few and many only where the store's catalog translates
     * them (the language has those forms), as the count labels of the wish
     * list and compare sidebars.
     *
     * @param float|int $count
     * @return string
     */
    private function countText(float|int $count): string
    {
        $display = (string) $count;
        $category = $this->pluralCategory($count);
        if ($category === 'few' && $this->isTranslated(__('%1 items (few)'))) {
            return (string) __('%1 items (few)', $display);
        }
        if ($category === 'many' && $this->isTranslated(__('%1 items (many)'))) {
            return (string) __('%1 items (many)', $display);
        }

        return $category === 'one' ? (string) __('%1 item', $display) : (string) __('%1 items', $display);
    }

    /**
     * Whether the store's catalogs translate the phrase (its rendering differs from its source).
     *
     * @param \Magento\Framework\Phrase $phrase
     * @return bool
     */
    private function isTranslated(\Magento\Framework\Phrase $phrase): bool
    {
        return $phrase->render() !== $phrase->getText();
    }

    /**
     * The CLDR plural category of the count in the store's language, `one`
     * for 1 and `other` otherwise when the intl formatter cannot tell.
     *
     * A count of exactly 1 is always `one`: without plural data for the
     * locale the formatter falls back to the root rules, which know only
     * `other`, and the line would read "1 items".
     *
     * @param float|int $count
     * @return string
     */
    private function pluralCategory(float|int $count): string
    {
        if ((float) $count === 1.0) {
            return 'one';
        }
        if (!class_exists(\MessageFormatter::class)) {
            return 'other';
        }
        $category = \MessageFormatter::formatMessage(
            (string) $this->localeResolver->getLocale(),
            self::PLURAL_PATTERN,
            [$count]
        );

        return is_string($category) && in_array($category, ['one', 'few', 'many', 'other'], true)
            ? $category
            : 'other';
    }
}
