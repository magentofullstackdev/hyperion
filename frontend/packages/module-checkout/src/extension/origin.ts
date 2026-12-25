// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The origins the files an entry of the configuration names may come from:
 * the page's own and `hyperion.staticOrigins`. The extension loader asks it
 * for a module, a payment row for its logo.
 */
import { peekCheckoutConfig } from '../bootstrap-config.js';

let pageOrigin = (): string => window.location.origin;

/** Replaces the page's origin in the unit tests; null puts it back. */
export function setPageOriginForTests(origin: (() => string) | null): void {
    pageOrigin = origin ?? ((): string => window.location.origin);
}

/** The absolute URL of `value` when it is an http(s) URL on one of the allowed origins, null otherwise. */
export function allowedStaticUrl(value: unknown): URL | null {
    if (typeof value !== 'string' || value.trim() === '') return null;
    let url: URL;
    try {
        url = new URL(value, `${pageOrigin()}/`);
    } catch {
        return null;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.origin === pageOrigin()) return url;
    const listed = peekCheckoutConfig()?.hyperion?.staticOrigins;
    return Array.isArray(listed) && listed.includes(url.origin) ? url : null;
}
