<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Controller\Cart;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Customer\Api\AddressRepositoryInterface;
use Magento\Directory\Model\AllowedCountries;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\App\Action\HttpPostActionInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Controller\ResultInterface;
use Magento\Framework\Data\Form\FormKey\Validator as FormKeyValidator;
use Magento\Framework\Exception\LocalizedException;
use Magento\Framework\Message\ManagerInterface as MessageManagerInterface;
use Magento\Framework\Model\AbstractExtensibleModel;
use Magento\Quote\Api\CartRepositoryInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magento\Quote\Model\Quote\Address\Rate;
use Magento\Store\Model\ScopeInterface;
use Magentofullstackdev\HyperionCheckout\Model\Cart\EstimateDestination;
use Magentofullstackdev\HyperionCheckout\Model\Cart\EstimateRequest;
use Magentofullstackdev\HyperionCheckout\Model\Cart\ShippingRateRules;
use Magentofullstackdev\HyperionCheckout\Model\Cart\StatusLine;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRenderer;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRenderer;
use Psr\Log\LoggerInterface;

/**
 * Cart page "Estimate Shipping and Tax": POST hyperion/cart/estimate.
 *
 * Fields: country_id, region_id or region, postcode, and optionally
 * estimate_method (`carrier_method`, one of the rates collected for that
 * address). What core's EstimatePost + EstimateUpdatePost do in two
 * requests happens here in one: the address goes on the quote's shipping
 * address, the rates are collected, the chosen method (when it is one of
 * them) is applied, the totals are recollected and the quote saved, so the
 * summary card shows the shipping cost and the taxes of that destination.
 * A country outside the store view's allowed countries is refused and not
 * written. A rate the carrier answered with an error, and the in-store
 * pickup rate (chosen in the checkout with its location), are never a
 * choice: posting their code is refused, and a quote that still carries
 * one loses it (a quote collected in store also loses its pickup location
 * and the store's street and city, `dropPickupLocation()`); the quote's
 * own method posted again with a new destination
 * that does not offer it is dropped without a message. With
 * `hyperion/cart/estimate_autoselect_cheapest` on, a request that chose no
 * method for a quote without one applies the cheapest rate. On a customer's
 * cart of a session that is not signed in (a restored persistent cart), the
 * saved destination is recorded as this session's own, so the estimator
 * shows it back (`EstimateDestination::rememberEntered()`).
 *
 * A signed-in customer's quote whose shipping address is linked to an
 * address book entry (the address chosen in the checkout) and a posted
 * destination that differs from that entry: the estimate is a PREVIEW. The
 * rates and totals are computed for the posted destination and rendered,
 * a posted method is applied to that unsaved state only, and nothing is
 * saved (core would import the book entry again on save and keep the
 * totals of the posted destination under it). A later render shows the
 * chosen address again; a plain post (no JavaScript) is redirected, so it
 * gets a notice instead. `EstimateRequest` tells the estimator what this
 * request did.
 *
 * HTMX requests get the cart fragment (`hyperion_checkout_cart_fragment`)
 * plus the toast out of band, like every other cart mutation, and the cart
 * page's status line with the number of rates and the order total
 * (`StatusLine`); a plain POST redirects back to the cart.
 *
 * GET hyperion/cart/estimate?prefill=1 (HTMX only) answers the estimate
 * panel alone, for a logged-in customer whose quote has no destination yet:
 * the rates of the default shipping address are collected in memory on the
 * quote address (core's ShippingMethodManagement does the same for the REST
 * estimate) and nothing is saved, so the quote keeps no destination until
 * the shopper picks a rate. The panel asks for it when it is opened; the
 * cart page itself never collects rates.
 *
 * Both verbs count against the `cart_estimate` rate limit group
 * (etc/frontend/di.xml).
 */
class Estimate implements HttpPostActionInterface, HttpGetActionInterface
{
    public const PARAM_PREFILL = 'prefill';
    public const CONFIG_AUTOSELECT_CHEAPEST = 'hyperion/cart/estimate_autoselect_cheapest';

    private const HTMX_HEADER = 'HX-Request';
    private const CART_HANDLE = 'hyperion_checkout_cart_fragment';
    private const CART_BLOCK = 'hyperion.cart.items';
    private const ESTIMATE_BLOCK = 'hyperion.cart.estimate';

    public function __construct(
        private readonly HttpRequest $request,
        private readonly FormKeyValidator $formKeyValidator,
        private readonly CheckoutSession $checkoutSession,
        private readonly CartRepositoryInterface $quoteRepository,
        private readonly MessageManagerInterface $messageManager,
        private readonly RedirectFactory $redirectFactory,
        private readonly RawFactory $rawFactory,
        private readonly CacheHeaders $cacheHeaders,
        private readonly MessageCollector $messageCollector,
        private readonly NotificationRenderer $notificationRenderer,
        private readonly FragmentRenderer $fragmentRenderer,
        private readonly LoggerInterface $logger,
        private readonly EstimateDestination $estimateDestination,
        private readonly AllowedCountries $allowedCountries,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly EstimateRequest $estimateRequest,
        private readonly AddressRepositoryInterface $customerAddressRepository,
        private readonly StatusLine $statusLine
    ) {
    }

    public function execute(): ResultInterface
    {
        if (!$this->request->isPost()) {
            return $this->prefill();
        }

        if (!$this->formKeyValidator->validate($this->request)) {
            $this->messageManager->addErrorMessage((string) __('Invalid Form Key. Please refresh the page.'));
            return $this->respond();
        }

        $country = $this->text('country_id', 3);
        $regionId = $this->text('region_id', 10);
        $region = $this->text('region', 255);
        $postcode = $this->text('postcode', 20);
        $method = $this->text('estimate_method', 100);

        try {
            $quote = $this->checkoutSession->getQuote();
            if (!$quote->getId() || $quote->isVirtual()) {
                return $this->respond();
            }
            if ($country === '' || !$this->isAllowedCountry($quote, $country)) {
                $this->messageManager->addErrorMessage((string) __('Please select a country.'));
                return $this->respond();
            }

            $address = $quote->getShippingAddress();
            $previousMethod = (string) $address->getShippingMethod();
            $preview = $this->isPreview($quote, $address, [
                'country_id' => $country,
                'region_id' => ctype_digit($regionId) && (int) $regionId > 0 ? (string) (int) $regionId : '',
                'region' => $region,
                'postcode' => $postcode,
            ]);
            $address->setCountryId($country)
                ->setRegionId($regionId !== '' ? (int) $regionId : null)
                ->setRegion($region !== '' ? $region : null)
                ->setPostcode($postcode !== '' ? $postcode : null)
                ->setCollectShippingRates(true);
            $this->dropPickupLocation($address);
            $entered = $preview ? null : $this->estimateDestination->takeEntered($quote);
            $this->estimateRequest->markSubmitted();
            $this->recollect($quote);

            $current = (string) $address->getShippingMethod();
            if ($current !== '' && !$this->isOffered($address->getGroupedAllShippingRates(), $current)) {
                $this->applyMethod($quote, $address, '');
                $this->recollect($quote);
            }

            // The form posts its checked radio with every change of the destination: the
            // quote's own method that the new destination no longer offers is no choice.
            if ($method !== '' && $method === $previousMethod
                && !$this->isOffered($address->getGroupedAllShippingRates(), $method)
            ) {
                $method = '';
            }

            if ($method !== '' && $method !== (string) $address->getShippingMethod()) {
                if (!$this->isOffered($address->getGroupedAllShippingRates(), $method)) {
                    $this->messageManager->addErrorMessage(
                        (string) __('The selected shipping method is not available for this address.')
                    );
                } else {
                    $this->applyMethod($quote, $address, $method);
                    $this->recollect($quote);
                }
            } elseif ($method === '' && (string) $address->getShippingMethod() === '') {
                $cheapest = $this->autoselectedMethod($quote, $address->getGroupedAllShippingRates());
                if ($cheapest !== '') {
                    $this->applyMethod($quote, $address, $cheapest);
                    $this->recollect($quote);
                }
            }

            if ($entered === null) {
                $this->estimateRequest->markPreview();
                if (!$this->request->getHeader(self::HTMX_HEADER)) {
                    // A plain post redirects: the unsaved figures would be lost without a word.
                    $this->messageManager->addNoticeMessage((string) __(
                        'Your order ships to the address chosen at checkout. Change the shipping address there to see the rates of another destination.'
                    ));
                }
            } else {
                $this->quoteRepository->save($quote);
                $this->estimateDestination->rememberEntered($quote, $entered);
            }
        } catch (LocalizedException $e) {
            $this->logger->warning('Hyperion cart estimate: rejected -- ' . $e->getMessage());
            $this->messageManager->addErrorMessage($e->getMessage());
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion cart estimate: failed', ['exception' => $e]);
            $this->messageManager->addErrorMessage((string) __("We can't estimate the shipping right now. Please try again."));
        }

        return $this->respond();
    }

    /**
     * The estimate panel with the rates of the customer's default shipping
     * address. Read only: the collection stays in memory. A request that is
     * not the panel's own (no HTMX header, no `prefill`) goes to the cart.
     */
    private function prefill(): ResultInterface
    {
        if (!$this->request->getHeader(self::HTMX_HEADER) || !$this->request->getParam(self::PARAM_PREFILL)) {
            return $this->redirectFactory->create()->setPath('checkout/cart');
        }

        try {
            $quote = $this->checkoutSession->getQuote();
            if ($quote->getId() && !$quote->isVirtual()) {
                $this->estimateDestination->prefill($quote->getShippingAddress());
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion cart estimate: prefill failed', ['exception' => $e]);
        }

        $response = $this->rawFactory->create();
        $response->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
        $response->setContents(
            $this->fragmentRenderer->render(self::CART_HANDLE, self::ESTIMATE_BLOCK, ['prefilled' => true])
        );

        return $this->cacheHeaders->applyPrivate($response);
    }

    /**
     * Set the shipping method on the address and on the quote's shipping
     * assignments: the repository save applies the assignment's method to
     * the address again, so an assignment left on the previous method
     * would bring that method back while the totals stay the new ones.
     */
    private function applyMethod(Quote $quote, Address $address, string $method): void
    {
        $address->setShippingMethod($method)->setCollectShippingRates(true);
        foreach ((array) $quote->getExtensionAttributes()?->getShippingAssignments() as $assignment) {
            $assignment->getShipping()->setMethod($method);
        }
    }

    /**
     * Make a quote collected in store a delivery quote of the posted destination.
     *
     * Its shipping address carries the pickup location (`pickup_location_code`,
     * an extension attribute of the in-store pickup modules of MSI) and the
     * store's street and city. On the save, core's in-store pickup plugin on
     * `ShippingAddressManagementInterface::assign()` replaces any address
     * that names a location with the location's address, whatever the
     * method: the store's address would stay under the totals of the posted
     * destination. The location goes with the pickup method, and the
     * store's street and city with it. The attribute exists only with those
     * modules: the extension attributes are read as the address holds them
     * (core's loader puts the location there) and the pair of accessors is
     * checked with `method_exists()`.
     *
     * @param Address $address
     * @return void
     */
    private function dropPickupLocation(Address $address): void
    {
        $attributes = $address->getData(AbstractExtensibleModel::EXTENSION_ATTRIBUTES_KEY);
        if (!is_object($attributes)
            || !method_exists($attributes, 'getPickupLocationCode')
            || !method_exists($attributes, 'setPickupLocationCode')
            || trim((string) $attributes->getPickupLocationCode()) === ''
        ) {
            return;
        }
        $attributes->setPickupLocationCode(null);
        $address->setData('street', null);
        $address->setData('city', null);
        // The address row must be written: core deletes the location row of
        // an address saved without a location.
        $address->setDataChanges(true);
    }

    /**
     * Collect the totals again even when this request already did: the
     * quote remembers a collection with `totals_collected_flag` and
     * `collectTotals()` returns early on the second call.
     */
    private function recollect(Quote $quote): void
    {
        $quote->setData('totals_collected_flag', false);
        $quote->collectTotals();
    }

    /**
     * Whether the method is one of the collected rates the shopper can
     * choose in the cart (`ShippingRateRules::isChoosable()`).
     *
     * @param array<string, array<int, Rate>> $groupedRates
     */
    private function isOffered(array $groupedRates, string $method): bool
    {
        foreach ($groupedRates as $rates) {
            foreach ($rates as $rate) {
                if ((string) $rate->getCode() !== $method) {
                    continue;
                }
                return ShippingRateRules::isChoosable($rate);
            }
        }
        return false;
    }

    /**
     * The code of the cheapest choosable rate when the store applies it by
     * itself (`hyperion/cart/estimate_autoselect_cheapest`), '' otherwise.
     *
     * @param Quote $quote
     * @param array<string, array<int, Rate>> $groupedRates
     * @return string
     */
    private function autoselectedMethod(Quote $quote, array $groupedRates): string
    {
        if (!$this->scopeConfig->isSetFlag(
            self::CONFIG_AUTOSELECT_CHEAPEST,
            ScopeInterface::SCOPE_STORE,
            $quote->getStoreId() ?: null
        )) {
            return '';
        }
        $cheapest = null;
        foreach ($groupedRates as $rates) {
            foreach ($rates as $rate) {
                if (ShippingRateRules::isChoosable($rate)
                    && ($cheapest === null || (float) $rate->getPrice() < (float) $cheapest->getPrice())
                ) {
                    $cheapest = $rate;
                }
            }
        }
        return $cheapest === null ? '' : (string) $cheapest->getCode();
    }

    /**
     * Whether the country is one the store view allows, the list its country
     * select offers (`general/country/allow` is a store view setting).
     *
     * @param Quote $quote
     * @param string $country
     * @return bool
     */
    private function isAllowedCountry(Quote $quote, string $country): bool
    {
        $storeId = (int) $quote->getStoreId();
        $allowed = $this->allowedCountries->getAllowedCountries(
            ScopeInterface::SCOPE_STORE,
            $storeId > 0 ? (string) $storeId : null
        );
        return in_array($country, (array) $allowed, true);
    }

    /**
     * Whether the posted destination is estimated without being saved: the
     * quote's shipping address is linked to an address book entry of the
     * signed-in customer and the destination differs from that entry. A
     * remembered cart of a session that is not signed in is detached from
     * the entry instead (`EstimateDestination::takeEntered()`); an entry
     * that cannot be read leaves the request on the saving path.
     *
     * @param Quote $quote
     * @param Address $address
     * @param array{country_id: string, region_id: string, region: string, postcode: string} $posted
     * @return bool
     */
    private function isPreview(Quote $quote, Address $address, array $posted): bool
    {
        $bookId = (int) $address->getCustomerAddressId();
        if ($bookId <= 0 || !$this->estimateDestination->isSignedInCart($quote)) {
            return false;
        }
        try {
            $entry = $this->customerAddressRepository->getById($bookId);
        } catch (\Throwable $e) {
            $this->logger->warning('Hyperion cart estimate: the address book entry of the quote cannot be read', [
                'exception' => $e,
            ]);
            return false;
        }
        $region = $entry->getRegion();
        $regionId = (int) ($entry->getRegionId() ?: $region?->getRegionId());

        return !$this->estimateDestination->isSameDestination($posted, [
            'country_id' => (string) $entry->getCountryId(),
            'region_id' => $regionId > 0 ? (string) $regionId : '',
            'region' => (string) $region?->getRegion(),
            'postcode' => (string) $entry->getPostcode(),
        ]);
    }

    private function text(string $param, int $maxLength): string
    {
        $value = $this->request->getParam($param);
        $value = is_string($value) ? trim($value) : '';
        return mb_substr($value, 0, $maxLength);
    }

    private function respond(): ResultInterface
    {
        if (!$this->request->getHeader(self::HTMX_HEADER)) {
            return $this->redirectFactory->create()->setPath('checkout/cart');
        }

        $messages = $this->messageCollector->collect();
        $tone = $messages['has_error'] ? NotificationRenderer::TONE_ERROR : NotificationRenderer::TONE_SUCCESS;

        $response = $this->rawFactory->create();
        $response->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
        $response->setContents(
            $this->fragmentRenderer->render(self::CART_HANDLE, self::CART_BLOCK)
            . "\n"
            . $this->notificationRenderer->render($messages['html'], $tone, true)
            . $this->statusLine->render((bool) $messages['has_error'], true, true)
        );

        return $this->cacheHeaders->applyPrivate($response);
    }
}
