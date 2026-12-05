// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * In-store pickup: the options and the value of the `store-pickup` kit
 * entry (`hyperion_store_pickup` in `hyperion.shippingExtensions`), the
 * pickup location as the REST search answers it, the person who collects
 * the order and the address the order ships to. These shapes are owned by
 * the in-store pickup module and the kit; they are not part of the public
 * extension contract.
 */

/** Whose name the pickup address carries: the collector's, or the store's. */
export type NameOnAddress = 'collector' | 'store';

/** What a filtered search says about the items of the cart at one location. */
export type PickupAvailability = 'all' | 'partial' | 'none';

/** The pickup rate, with Magento's field names (a REST shipping method). */
export interface StorePickupRate {
    readonly carrier_code: string;
    readonly method_code: string;
    readonly carrier_title: string;
    readonly method_title: string;
    readonly amount: number;
    readonly base_amount: number;
    readonly price_incl_tax: number;
    readonly price_excl_tax: number;
}

/** A leaf SKU of the cart and the quantity the cart holds. */
export interface StorePickupSku {
    readonly sku: string;
    readonly qty: number;
}

/** The map of the kit; `moduleUrl` null means no map. */
export interface StorePickupMapOption {
    readonly adapter: string;
    readonly moduleUrl: string | null;
    readonly options: Readonly<Record<string, unknown>>;
}

/** Options of the `store-pickup` kit entry (camelCase in the emitted configuration). */
export interface StorePickupKitOptions {
    /** Whether the cart can be collected in store at all. */
    readonly available: boolean;
    readonly websiteCode: string;
    /** Between the search term and the country (`advanced/in_store_pickup_api/search_term_delimiter`). */
    readonly delimiter: string;
    readonly searchRadiusKm: number;
    readonly searchLimit: number;
    readonly defaultCountryId: string;
    readonly rate: StorePickupRate | null;
    readonly nameOnAddress: NameOnAddress;
    readonly showAvailability: boolean;
    readonly distanceUnit: 'km' | 'mi';
    /** A URL template with `{lat}` and `{lng}`; null for no directions link. */
    readonly directionsUrl: string | null;
    readonly map: StorePickupMapOption | null;
    readonly skus: readonly StorePickupSku[];
}

/** The extension attributes the search adds to a location. */
export interface StorePickupLocationExtension {
    readonly hyperion_distance_km?: number | null;
    readonly hyperion_availability?: PickupAvailability | null;
    readonly hyperion_unavailable_skus?: readonly string[] | null;
}

/** A pickup location, keyed like an item of the REST search answer. */
export interface StorePickupLocation {
    readonly pickup_location_code: string;
    readonly name: string;
    readonly email?: string | null;
    readonly fax?: string | null;
    readonly contact_name?: string | null;
    /** Admin HTML: sanitized before it is rendered. */
    readonly description?: string | null;
    readonly latitude?: number | null;
    readonly longitude?: number | null;
    readonly country_id: string;
    readonly region_id?: number | null;
    readonly region?: string | null;
    readonly city: string;
    /** One string, as the source stores it. */
    readonly street: string;
    readonly postcode: string;
    readonly phone?: string | null;
    readonly extension_attributes?: StorePickupLocationExtension;
}

/** The person who collects the order. */
export interface StorePickupContact {
    readonly firstname: string;
    readonly lastname: string;
    readonly telephone: string;
}

/** The opaque state of the kit's value. */
export interface StorePickupState {
    readonly location: StorePickupLocation;
    readonly contact: StorePickupContact;
}

/** The value the kit reports and the server restores. */
export interface StorePickupValue {
    readonly address: { readonly pickup_location_code: string };
    readonly summary: { readonly label: string; readonly lines: readonly string[] };
    readonly state: StorePickupState;
}

/** The shipping address of a pickup order: the store's address, never the shopper's. */
export interface PickupAddress {
    readonly firstname: string;
    readonly lastname: string;
    readonly telephone: string;
    /** Exactly one line: the location's street unchanged. */
    readonly street: readonly [string];
    readonly city: string;
    readonly postcode: string;
    readonly country_id: string;
    readonly region_id: number | undefined;
    readonly region: string | undefined;
    readonly save_in_address_book: false;
}

/** One product of a filtered search: core keeps the sources that hold every SKU. */
export interface PickupSearchProduct {
    readonly sku: string;
    readonly extension_attributes: { readonly hyperion_qty: number };
}

/** The body of `POST inventory/in-store-pickup/pickup-locations/`. */
export interface PickupSearchBody {
    readonly searchRequest: {
        readonly area?: { readonly radius: number; readonly searchTerm: string };
        readonly scopeType: 'website';
        readonly scopeCode: string;
        readonly pageSize: number;
        readonly currentPage: number;
        readonly extension_attributes?: { readonly products_info: readonly PickupSearchProduct[] };
    };
}
