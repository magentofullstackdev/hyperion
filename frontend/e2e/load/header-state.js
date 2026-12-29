// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Load of the header state (GET /hyperion/header/state): private, so every request reaches PHP and the session.
//
//   k6 run -e BASE_URL=<url> [-e ARM=session|cookieless] [-e USERS=<n>] [-e RATE=<per second>] [-e SECONDS=<n>]
//          [-e PRODUCT=<path>] header-state.js
//
// ARM=session (default): 1 to USERS (30) shoppers over two minutes, held for SECONDS (120). Each has cookies of
//   its own, opens the product page, adds the product once, then asks for the header state every 1 to 3 seconds.
//   One guest cart per user stays in the store.
// ARM=cookieless: RATE (20) requests per second without a cookie, what a crawler that follows the address costs.
// Expected: no 5xx. The duration is the finding, it has no limit here.
/* global __ENV, __VU */
import { check, sleep } from 'k6';
import http from 'k6/http';
import { base, common, compressed, hold, judge, rate, safety, users } from './limits.js';

const arm = __ENV.ARM || 'session';
if (!['session', 'cookieless'].includes(arm)) throw new Error('ARM is session or cookieless');
const product = __ENV.PRODUCT || '/joust-duffle-bag.html';

const RAMP = 120;

export const options = {
    ...common,
    // The cookies of a user last for the run, not for one iteration.
    noCookiesReset: true,
    scenarios: {
        [arm]: arm === 'session'
            ? { executor: 'ramping-vus', startVUs: 1, stages: [{ duration: `${RAMP}s`, target: users(30) }, { duration: `${hold(120, RAMP)}s`, target: users(30) }], gracefulRampDown: '5s' }
            : { executor: 'constant-arrival-rate', rate: rate(20), timeUnit: '1s', duration: `${hold(120, 0)}s`, preAllocatedVUs: 20, maxVUs: 50 },
    },
    thresholds: { ...safety, checks: ['rate==1'], 'http_req_duration{name:header-state}': ['p(95)>=0'] },
};

const state = { headers: { ...compressed, 'HX-Request': 'true' }, tags: { name: 'header-state' } };
let hasCart = false;

/** The product page, then one add to cart with the form key the browser would have made. */
function fillCart() {
    const page = http.get(base + product, { headers: compressed, tags: { name: 'product' } });
    judge(page);
    const form = (page.body.match(/<form[^>]*id="product_addtocart_form"[^>]*>/) || [''])[0];
    const action = (form.match(/action="([^"]+)"/) || [])[1];
    const id = (page.body.match(/name="product"\s+value="(\d+)"/) || [])[1];
    if (!check({ action, id }, { 'the product page has its form': (f) => Boolean(f.action && f.id) })) return;
    const formKey = `load${String(__VU).padStart(4, '0')}${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`;
    http.cookieJar().set(base, 'form_key', formKey);
    const added = http.post(action.replace(/&amp;/g, '&'), { product: id, qty: '1', form_key: formKey }, { headers: { ...compressed, 'HX-Request': 'true' }, redirects: 0, tags: { name: 'add-to-cart' } });
    judge(added);
    // The theme names the product it added, or sends the shopper to the cart when the store is set to.
    hasCart = check(added, { 'the product is in the cart': (r) => /cart-added/.test(r.headers['Hx-Trigger'] || '') || Boolean(r.headers['Hx-Redirect']) });
}

export default function () {
    if (arm === 'session' && !hasCart) fillCart();
    const response = http.get(`${base}/hyperion/header/state`, arm === 'session' ? state : { ...state, jar: new http.CookieJar() });
    judge(response);
    // By its body: in production mode Varnish takes the header that names the fragment away.
    check(response, { 'the header state answered': (r) => r.status === 200 && r.body.includes('hx-swap-oob') });
    if (arm === 'session') sleep(1 + 2 * Math.random());
}
