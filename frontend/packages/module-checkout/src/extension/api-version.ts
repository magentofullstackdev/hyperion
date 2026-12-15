// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The version handshake: an element class declares the major it was
 * written for (`static hyperionApi = '1'`), a module of the generic pool
 * exports it (`hyperionApi`), and the checkout uses it only when that major
 * equals the major of its own version (`hyperion.extensionApi`). The reader
 * is the one the storefront uses too (`hyperion-shared/extension/api-version`).
 */
import { isSupportedApi as supports } from '@magentofullstackdev/hyperion-shared/extension/api-version';
import { EXTENSION_API } from './version.js';

export {
    apiMajor,
    apiVersionLogLine,
    apiVersionProblem,
    type ApiVersionProblem,
} from '@magentofullstackdev/hyperion-shared/extension/api-version';

/** True when `declared` (an element's `hyperionApi`) has the major of `supported`. */
export function isSupportedApi(declared: unknown, supported: string = EXTENSION_API): boolean {
    return supports(declared, supported);
}
