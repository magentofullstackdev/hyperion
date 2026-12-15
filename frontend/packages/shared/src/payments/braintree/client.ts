// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Shared Braintree client + device data.
 *
 * One client instance per client token and one data collector per
 * (token, PayPal flag) pair, both cached as promises so every payment
 * element of the page reuses them. A failed client creation is evicted so
 * the next attempt starts clean.
 *
 * Device data follows the core adapter (`adapter.js::setup`): the data
 * collector is always created, a collector failure is logged (its
 * description only, never the gateway's error object) and the payment goes
 * on without `device_data`.
 */
import { describeFailure } from '../failure.js';
import { loadBraintreeModule } from './sdk.js';
import type { BraintreeClient, ScriptLoader } from './types.js';

const clients = new Map<string, Promise<BraintreeClient>>();
const deviceData = new Map<string, Promise<string | null>>();

export function getBraintreeClient(loader: ScriptLoader, authorization: string): Promise<BraintreeClient> {
    const cached = clients.get(authorization);
    if (cached) return cached;
    const request = loadBraintreeModule(loader, 'client')
        .then((client) => client.create({ authorization }))
        .catch((err: unknown) => {
            clients.delete(authorization);
            throw err;
        });
    clients.set(authorization, request);
    return request;
}

export function getDeviceData(
    loader: ScriptLoader,
    authorization: string,
    options: { paypal?: boolean } = {}
): Promise<string | null> {
    const key = `${authorization}|${options.paypal ? 'paypal' : 'card'}`;
    const cached = deviceData.get(key);
    if (cached) return cached;
    const request = Promise.all([getBraintreeClient(loader, authorization), loadBraintreeModule(loader, 'data-collector')])
        .then(([client, collector]) => collector.create({
            client,
            ...(options.paypal ? { paypal: true } : {}),
        }))
        .then((instance) => instance.deviceData)
        .catch((err: unknown) => {
            deviceData.delete(key);
            console.error(`[hyperion] Braintree device data collection failed: ${describeFailure(err)}`);
            return null;
        });
    deviceData.set(key, request);
    return request;
}

export function resetBraintreeClientsForTests(): void {
    clients.clear();
    deviceData.clear();
}
