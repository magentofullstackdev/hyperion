<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\ViewModel;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Directory\Api\CountryInformationAcquirerInterface;
use Magento\Framework\Escaper;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationInterface;
use Magento\Sales\Api\Data\OrderAddressInterface;
use Magento\Sales\Api\Data\OrderInterface;
use Magento\Sales\Api\OrderRepositoryInterface;
use Magento\Sales\Model\Order;
use Magentofullstackdev\HyperionStorePickup\Model\Checkout\PickupRate;
use Magentofullstackdev\HyperionStorePickup\Model\Checkout\SelectedLocation;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use Psr\Log\LoggerInterface;

/**
 * The pickup card of an order placed for in-store pickup (order view, print
 * pages, success page).
 *
 * `getPickup()` answers null for any other order. For a pickup order it
 * returns:
 *   title             "Pick up at" (translated)
 *   name              the store name
 *   street            street lines joined with ", "
 *   city, postcode, region
 *   country           the country name in the store locale
 *   phone             the store telephone, '' when none
 *   description_html  the store description, sanitized: only the escaper's
 *                     allowed tags of ALLOWED_TAGS survive (print it as is)
 *   directions_url    the directions link, null without coordinates or template
 * The location is read for the website of the order's store. When it no
 * longer exists the card falls back to the order's shipping address (no
 * name, no phone, no description, no directions).
 *
 * The pickup location code is an extension attribute core fills only when
 * the order is loaded through the order repository; pages that load the
 * order another way (the order view, the success page) get it from the
 * repository here, and only for orders whose method is `instore_pickup`.
 *
 * @api
 */
class OrderPickup implements ArgumentInterface, ResetAfterRequestInterface
{
    /**
     * Tags the store description may keep.
     *
     * @internal The list may change in a minor release.
     */
    public const ALLOWED_TAGS = ['p', 'br', 'b', 'strong', 'i', 'em', 'ul', 'ol', 'li', 'a', 'span'];

    /** @var array<int, array<string, mixed>|null> the answer per order id */
    private array $memo = [];

    /**
     * @param SelectedLocation $selectedLocation
     * @param OrderRepositoryInterface $orderRepository
     * @param Config $config
     * @param CountryInformationAcquirerInterface $countryInformation
     * @param Escaper $escaper
     * @param CheckoutSession $checkoutSession
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly SelectedLocation $selectedLocation,
        private readonly OrderRepositoryInterface $orderRepository,
        private readonly Config $config,
        private readonly CountryInformationAcquirerInterface $countryInformation,
        private readonly Escaper $escaper,
        private readonly CheckoutSession $checkoutSession,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The pickup card of an order, null when the order is not a pickup order.
     *
     * @param OrderInterface $order
     * @return array<string, mixed>|null the keys of the class description
     */
    public function getPickup(OrderInterface $order): ?array
    {
        $orderId = (int) $order->getEntityId();
        if ($orderId > 0 && array_key_exists($orderId, $this->memo)) {
            return $this->memo[$orderId];
        }
        $pickup = $this->build($order);
        if ($orderId > 0) {
            $this->memo[$orderId] = $pickup;
        }
        return $pickup;
    }

    /**
     * The pickup card of the order the checkout just placed (success page).
     *
     * @return array<string, mixed>|null the shape of getPickup()
     */
    public function getLastOrderPickup(): ?array
    {
        try {
            $order = $this->checkoutSession->getLastRealOrder();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion store pickup: the last order could not be read', ['exception' => $e]);
            return null;
        }
        return $order->getEntityId() ? $this->getPickup($order) : null;
    }

    /**
     * The confirmation sentence of the success page for a pickup order.
     *
     * @return string
     */
    public function getSuccessMessage(): string
    {
        return (string) __('We\'ll email you an order and pick-up confirmation with details.');
    }

    /**
     * @inheritdoc
     */
    public function _resetState(): void
    {
        $this->memo = [];
    }

    /**
     * @param OrderInterface $order
     * @return array<string, mixed>|null
     */
    private function build(OrderInterface $order): ?array
    {
        if ($order->getIsVirtual() || !$order instanceof Order) {
            return null;
        }
        $isPickupMethod = $order->getShippingMethod() === PickupRate::SHIPPING_METHOD;
        $code = '';
        try {
            $code = $this->pickupLocationCode($order, $isPickupMethod);
            if ($code === '' && !$isPickupMethod) {
                return null;
            }
            $storeId = (int) $order->getStoreId();
            $location = $code !== ''
                ? $this->selectedLocation->get($code, $this->config->getWebsiteCode($storeId))
                : null;
            if ($location !== null) {
                return $this->fromLocation($location, $storeId);
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion store pickup: the pickup location of an order could not be read', [
                'order_id' => $order->getEntityId(),
                'exception' => $e,
            ]);
        }
        if ($code === '' && !$isPickupMethod) {
            return null;
        }
        $address = $order->getShippingAddress();
        return $address instanceof OrderAddressInterface ? $this->fromAddress($address) : null;
    }

    /**
     * The pickup location code of the order, '' when it has none.
     *
     * @param Order $order
     * @param bool $isPickupMethod
     * @return string
     */
    private function pickupLocationCode(Order $order, bool $isPickupMethod): string
    {
        $code = trim((string) $order->getExtensionAttributes()?->getPickupLocationCode());
        if ($code !== '' || !$isPickupMethod || !$order->getEntityId()) {
            return $code;
        }
        $loaded = $this->orderRepository->get((int) $order->getEntityId());
        return trim((string) $loaded->getExtensionAttributes()?->getPickupLocationCode());
    }

    /**
     * @param PickupLocationInterface $location
     * @param int $storeId
     * @return array<string, mixed>
     */
    private function fromLocation(PickupLocationInterface $location, int $storeId): array
    {
        return [
            'title' => (string) __('Pick up at'),
            'name' => trim((string) $location->getName()),
            'street' => $this->street((string) $location->getStreet()),
            'city' => trim((string) $location->getCity()),
            'postcode' => trim((string) $location->getPostcode()),
            'region' => trim((string) $location->getRegion()),
            'country' => $this->countryName((string) $location->getCountryId()),
            'phone' => trim((string) $location->getPhone()),
            'description_html' => $this->description((string) $location->getDescription()),
            'directions_url' => $this->config->buildDirectionsUrl(
                $location->getLatitude(),
                $location->getLongitude(),
                $storeId
            ),
        ];
    }

    /**
     * @param OrderAddressInterface $address
     * @return array<string, mixed>
     */
    private function fromAddress(OrderAddressInterface $address): array
    {
        return [
            'title' => (string) __('Pick up at'),
            'name' => trim((string) $address->getCompany()),
            'street' => $this->street(implode("\n", (array) $address->getStreet())),
            'city' => trim((string) $address->getCity()),
            'postcode' => trim((string) $address->getPostcode()),
            'region' => trim((string) $address->getRegion()),
            'country' => $this->countryName((string) $address->getCountryId()),
            'phone' => '',
            'description_html' => '',
            'directions_url' => null,
        ];
    }

    /**
     * @param string $street
     * @return string
     */
    private function street(string $street): string
    {
        return implode(', ', array_filter(
            array_map('trim', preg_split('/\R/', $street) ?: []),
            static fn (string $line): bool => $line !== ''
        ));
    }

    /**
     * @param string $description
     * @return string
     */
    private function description(string $description): string
    {
        $description = trim($description);
        return $description === '' ? '' : (string) $this->escaper->escapeHtml($description, self::ALLOWED_TAGS);
    }

    /**
     * The country name in the store locale, the code when it is unknown.
     *
     * @param string $countryId
     * @return string
     */
    private function countryName(string $countryId): string
    {
        if ($countryId === '') {
            return '';
        }
        try {
            return (string) ($this->countryInformation->getCountryInfo($countryId)->getFullNameLocale() ?: $countryId);
        } catch (\Throwable $e) {
            $this->logger->debug('Hyperion store pickup: unknown country of a pickup card', [
                'country_id' => $countryId,
                'exception' => $e,
            ]);
            return $countryId;
        }
    }
}
