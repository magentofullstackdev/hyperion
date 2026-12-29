// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// What both load scripts share: the base URL (required, no default), the limits no setting can pass, the
// counters and the thresholds that stop a run. Read README.md before a run.
/* global __ENV */
import { Counter, Rate } from 'k6/metrics';

const MAX_RATE = 300;
const MAX_USERS = 50;
const MAX_SECONDS = 300;
// A store on a public address: only on purpose, and only a trickle.
const PUBLIC_RATE = 10;
const PUBLIC_USERS = 5;

const LOCAL_HOST = /(^|\.)(localhost|local|test)$|^(127|10)(\.\d{1,3}){3}$|^192\.168(\.\d{1,3}){2}$|^172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2}$/;

// A host and a port, nothing else: a user part would hide the real host.
const address = /^https?:\/\/([a-z0-9.-]+)(:\d+)?\/*$/i.exec(__ENV.BASE_URL || '');
if (!address) {
    throw new Error('BASE_URL is required, scheme and host only, for example -e BASE_URL=https://shop.local');
}
export const base = __ENV.BASE_URL.replace(/\/+$/, '');
const host = address[1].toLowerCase();
const isLocal = LOCAL_HOST.test(host);
if (!isLocal && __ENV.PUBLIC_HOST !== host) {
    throw new Error(`${host} is not a local host. A load run needs the consent of whoever runs that store; with it, repeat the name: -e PUBLIC_HOST=${host}`);
}

function setting(name, fallback, max) {
    const value = Number(__ENV[name] || Math.min(fallback, max));
    if (!Number.isInteger(value) || value < 1 || value > max) {
        throw new Error(`${name}=${__ENV[name]}: a whole number from 1 to ${max} is expected for ${host}`);
    }
    return value;
}
/** Requests per second, users and seconds of a run: the environment, else the fallback, never above the limit. */
export const rate = (fallback) => setting('RATE', fallback, isLocal ? MAX_RATE : PUBLIC_RATE);
export const users = (fallback) => setting('USERS', fallback, isLocal ? MAX_USERS : PUBLIC_USERS);
/** Seconds at full load; `ramp` is the time before it, both together stay under the limit. */
export const hold = (fallback, ramp) => setting('SECONDS', fallback, MAX_SECONDS - ramp);

export const serverErrors = new Rate('server_errors');
export const limited = new Rate('answers_429');
export const unexpected = new Counter('unexpected_answers');

/** What a browser asks for: Varnish stores text compressed and would unpack it for a client that does not. */
export const compressed = { 'Accept-Encoding': 'gzip' };

/** Counts an answer: 5xx (or none), 429, or one that is neither expected. */
export function judge(response, expected = [200]) {
    serverErrors.add(response.status === 0 || response.status >= 500);
    limited.add(response.status === 429);
    if (!expected.includes(response.status)) unexpected.add(1, { status: String(response.status) });
}

/** The options every scenario shares: self-signed certificates accepted, a run stops above 5% of errors. */
export const common = {
    insecureSkipTLSVerify: true,
    userAgent: 'hyperion-load-test',
    summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
    setupTimeout: '180s',
};
export const safety = {
    server_errors: [
        { threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '5s' },
        'rate==0',
    ],
    unexpected_answers: ['count==0'],
};
