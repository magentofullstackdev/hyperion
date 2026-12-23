// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Whether the store under test has Varnish in front. Every script assumes it has, as the documented
// setup does. A store on Magento's built-in page cache is told with `--no-edge` on the command line
// (anywhere; removed from `process.argv` when this module loads, so the positional arguments keep
// their place) or with HYPERION_E2E_NO_EDGE=1 in the environment, which reaches every script a
// driver starts.
//
// What changes without the edge, and what a script does about it:
//   - nothing assembles ESI: the origin prints no `<esi:include>` and the two menus are inline in
//     every page, with their cache tags. Checks of the include are skipped; the purge scope of a
//     menu change is every page, not the two fragments.
//   - the cache verdict comes from the built-in cache, in developer mode only: HIT and MISS, never
//     UNCACHEABLE (a page that is not stored says MISS on every request).
//   - the VCL does not normalize the address: each value of a marketing parameter is an entry of its
//     own (the built-in cache does sort the query).
//   - the origin is the web server itself (`ORIGIN`), not the port behind Varnish.
// Import it before anything reads `process.argv`.
const flagAt = process.argv.indexOf('--no-edge');
if (flagAt !== -1) process.argv.splice(flagAt, 1);

/** True when the store is served without Varnish. */
export const noEdge = flagAt !== -1 || process.env.HYPERION_E2E_NO_EDGE === '1';

/** The origin as the php-fpm container of the install reaches it, without a trailing slash. */
export const ORIGIN = noEdge ? 'http://web' : 'http://web:8080';

/** The verdict of a response that is never stored: the VCL names it, the built-in cache says MISS each time. */
export const NEVER_STORED = noEdge ? 'MISS' : 'UNCACHEABLE';

/** The reason printed on a SKIP line of a check that needs the edge. */
export const NO_EDGE_REASON = 'the store runs without Varnish (--no-edge)';
