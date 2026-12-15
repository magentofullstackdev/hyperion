// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The version handshake of the extension API, shared by the checkout's
 * loader and the storefront's: an element class declares the major it was
 * written for (`static hyperionApi = '1'`) and is used only when that major
 * equals the major of the API the page runs.
 *
 * A version is read like the server reads `api_version`
 * (`Magentofullstackdev\HyperionCheckout\Model\Extension\EntryRules`): after
 * a trim, digits, then nothing or a dot or a hyphen followed by letters,
 * digits, dots and hyphens.
 *
 * The two log sentences are the same on both sides, so a console line reads
 * alike in the checkout and on the storefront.
 */

const API_VERSION_PATTERN = /^([0-9]+)(?:[.-][0-9A-Za-z.-]*)?$/;

/** The log sentence of an element class that declares no `hyperionApi`. */
export const API_VERSION_MISSING_SENTENCE =
    'an extension element does not declare the API version it was written for (static hyperionApi is missing)';

/** The log sentence of an element class that declares another major. */
export const API_VERSION_MISMATCH_SENTENCE = 'an extension element was written for another API version';

/** Why an element class may not be used: no declaration, or another major. */
export type ApiVersionProblem = 'missing' | 'mismatch';

/** The major of a version (`"1.0-beta"` -> `"1"`), null when it has none. */
export function apiMajor(version: unknown): string | null {
    if (typeof version !== 'string' && typeof version !== 'number') return null;
    const match = API_VERSION_PATTERN.exec(String(version).trim());
    return match ? String(Number(match[1])) : null;
}

/** True when `declared` (an element's `hyperionApi`) has the major of `supported`. */
export function isSupportedApi(declared: unknown, supported: string): boolean {
    const major = apiMajor(declared);
    return major !== null && major === apiMajor(supported);
}

/** True when a class states a version at all: anything but undefined, null or a blank string. */
export function declaresApi(declared: unknown): boolean {
    if (declared === undefined || declared === null) return false;
    return typeof declared !== 'string' || declared.trim() !== '';
}

/** Null when `declared` runs on `supported`, else why it does not. */
export function apiVersionProblem(declared: unknown, supported: string): ApiVersionProblem | null {
    if (isSupportedApi(declared, supported)) return null;
    return declaresApi(declared) ? 'mismatch' : 'missing';
}

/** The log line of a problem: its sentence, then the caller's description of the entry. */
export function apiVersionLogLine(problem: ApiVersionProblem, details: string): string {
    const sentence = problem === 'missing' ? API_VERSION_MISSING_SENTENCE : API_VERSION_MISMATCH_SENTENCE;
    return details === '' ? sentence : `${sentence}: ${details}`;
}
