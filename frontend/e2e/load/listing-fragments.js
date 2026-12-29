// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Load of the public listing fragments (GET /hyperion/category/filter), behind Varnish.
//
//   k6 run -e BASE_URL=<url> [-e MODE=cached|cold] [-e SHIELD=on|off] [-e RATE=<per second>] [-e SECONDS=<n>]
//          [-e CATEGORIES=<path,path>] listing-fragments.js
//
// MODE=cached (default): the links the category pages themselves print, warmed once, then a ramp to RATE (200)
//   held for SECONDS (120). Expected: no 5xx, 95% of the answers under 50 ms, more than 95% served by Varnish.
// MODE=cold: a combination of filter, order, direction, mode and page never asked before on every request, RATE
//   5 for SECONDS 120. SHIELD=on (default) expects the rate limiter: a share of 429, each with Retry-After, and
//   no 5xx. SHIELD=off measures the origin: the limiter of the store was raised for the run, a 429 is an error.
/* global __ENV, __ITER */
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import { Rate } from 'k6/metrics';
import { base, common, compressed, hold, judge, rate, safety } from './limits.js';

const mode = __ENV.MODE || 'cached';
const shield = __ENV.SHIELD || 'on';
if (!['cached', 'cold'].includes(mode) || !['on', 'off'].includes(shield)) throw new Error('MODE is cached or cold, SHIELD is on or off');
const categories = (__ENV.CATEGORIES || '/women/tops-women.html,/women/bottoms-women.html,/men/tops-men.html,/men/bottoms-men.html,/gear/bags.html').split(',');

const RAMP = 30;
const hits = new Rate('varnish_hits');
const cached = mode === 'cached';

export const options = {
    ...common,
    scenarios: {
        [mode]: cached
            ? { executor: 'ramping-arrival-rate', startRate: 10, timeUnit: '1s', preAllocatedVUs: 25, maxVUs: 50, stages: [{ duration: `${RAMP}s`, target: rate(200) }, { duration: `${hold(120, RAMP)}s`, target: rate(200) }] }
            : { executor: 'constant-arrival-rate', rate: rate(5), timeUnit: '1s', duration: `${hold(120, 0)}s`, preAllocatedVUs: 10, maxVUs: 50 },
    },
    thresholds: {
        ...safety,
        ...(cached
            ? { [`http_req_duration{scenario:${mode}}`]: ['p(95)<50'], varnish_hits: ['rate>0.95'] }
            : { [`http_req_duration{scenario:${mode}}`]: ['p(95)>=0'], answers_429: [shield === 'on' ? 'rate>0' : 'rate==0'], checks: ['rate==1'] }),
    },
};

// The debug header makes Varnish name its verdict, to the clients of its debug access list only.
const headers = { ...compressed, 'HX-Request': 'true', 'X-Magento-Debug': '1' };
const decode = (text) => text.replace(/&amp;/g, '&').replace(/&#x3D;|&#61;/gi, '=').replace(/&#x3F;|&#63;/gi, '?').replace(/&#x25;|&#37;/gi, '%');

/** The fragment addresses a category page prints: sort orders, filters, pages. */
function links(path) {
    const page = http.get(base + path);
    if (page.status !== 200) throw new Error(`${path} answered ${page.status}`);
    const found = (page.body.match(/https?:\/\/[^"'\s<>]*\/hyperion\/category\/filter[^"'\s<>]*/g) || []).map(decode);
    return [...new Set(found)].filter((url) => url.startsWith(`${base}/`));
}

export function setup() {
    const perCategory = categories.map((path) => ({ path, urls: links(path) }));
    const empty = perCategory.filter((c) => c.urls.length === 0).map((c) => c.path);
    if (empty.length) throw new Error(`no fragment link on ${empty.join(', ')}`);
    if (!cached) return { listings: perCategory.map(({ urls }) => coldParts(urls)) };
    const urls = perCategory.flatMap((c) => c.urls.slice(0, 20));
    // Each address reaches PHP once here, under the default budget of the shield (25 in 10 seconds).
    for (const url of urls) {
        const response = http.get(url, { headers });
        if (response.status === 429) sleep(Number(response.headers['Retry-After'] || 10));
        sleep(0.45);
    }
    console.log(`${urls.length} fragment addresses of ${categories.length} categories`);
    return { urls };
}

/** What a category offers to combine: its id and one value of each filter it prints. */
function coldParts(urls) {
    const query = (url) => url.split('?')[1].split('&').map((pair) => pair.split('='));
    const toolbar = /^(id|p|q|append|product_list_\w+)$/;
    const filters = new Map();
    for (const url of urls) for (const [name, value] of query(url)) if (!toolbar.test(name)) filters.set(`${name}=${value}`, true);
    return { address: urls[0].split('?')[0], id: query(urls[0]).find(([name]) => name === 'id')[1], filters: ['', ...filters.keys()] };
}

/** The n-th combination: every digit of a mixed base, so no two requests of a run are the same. */
function combination(listings, n) {
    const digit = (list) => {
        const value = list[n % list.length];
        n = Math.floor(n / list.length);
        return value;
    };
    const listing = digit(listings);
    const query = [`id=${listing.id}`, digit(listing.filters), `product_list_order=${digit(['position', 'name', 'price'])}`, `product_list_dir=${digit(['asc', 'desc'])}`,
        `product_list_mode=${digit(['grid', 'list'])}`, `p=${1 + n}`];
    return `${listing.address}?${query.filter(Boolean).join('&')}`;
}

export default function (data) {
    if (cached) {
        const response = http.get(data.urls[Math.floor(Math.random() * data.urls.length)], { headers, tags: { name: 'fragment' } });
        judge(response);
        hits.add((response.headers['X-Magento-Cache-Debug'] || '').startsWith('HIT'));
        return;
    }
    const response = http.get(combination(data.listings, exec.scenario.iterationInTest), { headers, tags: { name: 'fragment' } });
    judge(response, shield === 'on' ? [200, 429] : [200]);
    if (response.status === 429) check(response, { '429 names Retry-After': (r) => Number(r.headers['Retry-After']) > 0 });
    if (__ITER === 0 && response.status === 200) check(response, { 'a fragment, not a page': (r) => !/<html/i.test(r.body) });
}
