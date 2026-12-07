// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The cart estimator: the focus comes back to the control that started an
// estimate once the cart is swapped, and the last destination with rates
// is remembered per store view and put back, without a request, into an
// estimator that holds none.

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import '../../components/hyperion-region-select.js';
import { installEstimateMemory, readDestination } from '../estimate-memory.js';

const KEY = 'hyperion_estimate_dest:default';

const REGIONS = JSON.stringify({
    US: { 12: { code: 'CA', name: 'California' }, 21: { code: 'HI', name: 'Hawaii' } },
    IT: { 300: { code: 'RM', name: 'Roma' } },
});

function cart({ outcome = 'none', country = 'US', regionId = '', region = '', postcode = '', rates = [], checked = '', key = 'default', lazy = false } = {}) {
    const wrapper = document.createElement('div');
    wrapper.id = 'hyperion-cart-items';
    const regionOptions = country === 'US'
        ? `<option value="">Select</option><option value="12"${regionId === '12' ? ' selected' : ''}>California</option><option value="21"${regionId === '21' ? ' selected' : ''}>Hawaii</option>`
        : '<option value="">Select</option>';
    wrapper.innerHTML = `
        <form id="hyperion-cart-form"><input type="number" name="cart[1][qty]" value="1"></form>
        <details open data-hyperion-cart-estimate${key === null ? '' : ` data-hyperion-estimate-key="${key}"`} data-hyperion-estimate-outcome="${outcome}">
            <summary>Estimate Shipping and Tax</summary>
            <form data-hyperion-cart-estimate-form>
                <input type="hidden" name="form_key" value="abc">
                <hyperion-region-select regions='${REGIONS}' required-countries='["US"]' region-id="${regionId}" region="${region}">
                    <select name="country_id" id="estimate_country_id" data-country-select>
                        <option value="US"${country === 'US' ? ' selected' : ''}>United States</option>
                        <option value="IT"${country === 'IT' ? ' selected' : ''}>Italy</option>
                        <option value="DE"${country === 'DE' ? ' selected' : ''}>Germany</option>
                    </select>
                    <div data-region-field>
                        <label data-region-label for="estimate_region_id">State/Province</label>
                        <select name="region_id" id="estimate_region_id" data-region-select>${regionOptions}</select>
                        <input type="text" name="" id="estimate_region" data-region-input value="${region}" hidden>
                    </div>
                    <input type="text" name="postcode" id="estimate_postcode" data-postcode-input value="${postcode}">
                </hyperion-region-select>
                <button type="submit">Estimate</button>
                <div data-hyperion-cart-estimate-rates-slot${lazy ? ' data-hyperion-cart-estimate-lazy hx-get="/hyperion/cart/estimate/?prefill=1" hx-trigger="toggle from:closest details once"' : ''}>
                    ${rates.length === 0 ? '' : `<fieldset data-hyperion-cart-estimate-rates>${rates.map((code) => `<label><input type="radio" name="estimate_method" value="${code}"${code === checked ? ' checked' : ''}> ${code}</label>`).join('')}</fieldset>`}
                </div>
            </form>
        </details>`;
    // happy-dom selects the wrong option when the third one is printed
    // `selected`; a browser selects the printed one.
    wrapper.querySelector('#estimate_country_id').value = country;
    return wrapper;
}

const form = () => document.querySelector('[data-hyperion-cart-estimate-form]');
const radio = (code) => document.querySelector(`input[name="estimate_method"][value="${code}"]`);

/** What htmx does around a request of `elt`: beforeRequest, beforeSwap, the swap of the cart, afterSwap, afterRequest, the settle. */
function estimateRequest(elt, { triggeringEvent = null } = {}) {
    const xhr = {};
    const requestConfig = { elt, triggeringEvent };
    elt.dispatchEvent(new CustomEvent('htmx:beforeRequest', {
        bubbles: true,
        detail: { elt, xhr, requestConfig },
    }));
    return {
        xhr,
        swap(next, { focusId, beforeSwap, beforeSettle } = {}) {
            beforeSwap?.();
            const current = document.getElementById('hyperion-cart-items');
            current.dispatchEvent(new CustomEvent('htmx:beforeSwap', { bubbles: true, detail: { xhr, requestConfig, target: current, shouldSwap: true } }));
            current.replaceWith(next);
            // htmx restores the focus itself to an element of the same id.
            if (focusId) document.getElementById(focusId)?.focus();
            next.dispatchEvent(new CustomEvent('htmx:afterSwap', { bubbles: true, detail: { elt, xhr, target: next } }));
            elt.dispatchEvent(new CustomEvent('htmx:afterRequest', { bubbles: true, detail: { elt, xhr, successful: true } }));
            beforeSettle?.();
            next.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { elt: next, xhr, target: next } }));
        },
        fail() {
            elt.dispatchEvent(new CustomEvent('htmx:afterRequest', { bubbles: true, detail: { elt, xhr, successful: false } }));
        },
    };
}

const RATES = ['flatrate_flatrate', 'tablerate_bestway'];
const DESTINATION = { country_id: 'US', region_id: '21', region: '', postcode: '96813' };

beforeEach(() => {
    localStorage.clear();
});

afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    document.body.innerHTML = '';
});

describe('estimate memory: focus after the swap', () => {
    test('a rate radio keeps the focus by its name and value, without scrolling', () => {
        document.body.appendChild(cart({ outcome: 'rates', ...DESTINATION, regionId: '21', rates: RATES, checked: 'flatrate_flatrate' }));
        installEstimateMemory(document);
        radio('tablerate_bestway').focus();
        const request = estimateRequest(form());
        const next = cart({ outcome: 'rates', ...DESTINATION, regionId: '21', rates: RATES, checked: 'tablerate_bestway' });
        const focus = vi.spyOn(next.querySelector('input[value="tablerate_bestway"]'), 'focus');
        request.swap(next);
        expect(document.activeElement).toBe(radio('tablerate_bestway'));
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    test('the Estimate button keeps the focus although it has neither id nor name', () => {
        document.body.appendChild(cart());
        installEstimateMemory(document);
        form().querySelector('button[type="submit"]').focus();
        const request = estimateRequest(form());
        request.swap(cart({ outcome: 'rates', ...DESTINATION, regionId: '21', rates: RATES }));
        expect(document.activeElement).toBe(form().querySelector('button[type="submit"]'));
    });

    test('a rate that is gone gives the focus to the checked rate of the same name', () => {
        document.body.appendChild(cart({ outcome: 'rates', rates: RATES }));
        installEstimateMemory(document);
        radio('tablerate_bestway').focus();
        const request = estimateRequest(form());
        request.swap(cart({ outcome: 'rates', rates: ['flatrate_flatrate', 'freeshipping_freeshipping'], checked: 'freeshipping_freeshipping' }));
        expect(document.activeElement).toBe(radio('freeshipping_freeshipping'));
    });

    test('the focus htmx gave back by id is left where it is', () => {
        document.body.appendChild(cart());
        installEstimateMemory(document);
        document.getElementById('estimate_postcode').focus();
        const request = estimateRequest(form());
        const next = cart({ outcome: 'rates', ...DESTINATION, regionId: '21', rates: RATES });
        const radioFocus = vi.spyOn(next.querySelector('input[value="flatrate_flatrate"]'), 'focus');
        request.swap(next, { focusId: 'estimate_postcode' });
        expect(document.activeElement).toBe(document.getElementById('estimate_postcode'));
        expect(radioFocus).not.toHaveBeenCalled();
    });

    test('a click that focused nothing hands the focus to the control it triggered from', () => {
        document.body.appendChild(cart({ outcome: 'rates', rates: RATES }));
        installEstimateMemory(document);
        const change = new Event('change', { bubbles: true });
        radio('tablerate_bestway').dispatchEvent(change);
        const request = estimateRequest(form(), { triggeringEvent: change });
        request.swap(cart({ outcome: 'rates', rates: RATES, checked: 'tablerate_bestway' }));
        expect(document.activeElement).toBe(radio('tablerate_bestway'));
    });

    test('a request of another form and a failed estimate move no focus at a later swap', () => {
        document.body.appendChild(cart({ outcome: 'rates', rates: RATES }));
        installEstimateMemory(document);
        radio('flatrate_flatrate').focus();
        estimateRequest(form()).fail();
        const qty = document.querySelector('#hyperion-cart-form input');
        qty.focus();
        const request = estimateRequest(document.getElementById('hyperion-cart-form'));
        request.swap(cart({ outcome: 'rates', rates: RATES }));
        expect(document.activeElement).not.toBe(radio('flatrate_flatrate'));
    });

    test('the focus moves at the settle of the swap, not before', () => {
        document.body.appendChild(cart({ outcome: 'rates', rates: RATES }));
        installEstimateMemory(document);
        radio('tablerate_bestway').focus();
        const request = estimateRequest(form());
        let atSwap = null;
        request.swap(cart({ outcome: 'rates', rates: RATES, checked: 'tablerate_bestway' }), {
            beforeSettle: () => { atSwap = document.activeElement; },
        });
        expect(atSwap).toBe(document.body);
        expect(document.activeElement).toBe(radio('tablerate_bestway'));
    });

    test('a focus the shopper moved elsewhere before the settle stays there', () => {
        document.body.appendChild(cart({ outcome: 'rates', rates: RATES }));
        document.body.insertAdjacentHTML('beforeend', '<a id="elsewhere" href="#">x</a>');
        installEstimateMemory(document);
        radio('tablerate_bestway').focus();
        const request = estimateRequest(form());
        request.swap(cart({ outcome: 'rates', rates: RATES, checked: 'tablerate_bestway' }), {
            beforeSettle: () => document.getElementById('elsewhere').focus(),
        });
        expect(document.activeElement).toBe(document.getElementById('elsewhere'));
    });

    test('a focus moved into the coupon field before the swap is not taken back to the estimator', () => {
        const current = cart({ outcome: 'rates', rates: RATES });
        current.insertAdjacentHTML('beforeend', '<input type="text" name="coupon_code" id="coupon-field">');
        document.body.appendChild(current);
        installEstimateMemory(document);
        radio('tablerate_bestway').focus();
        const request = estimateRequest(form());
        const next = cart({ outcome: 'rates', rates: RATES, checked: 'tablerate_bestway' });
        const focus = vi.spyOn(next.querySelector('input[value="tablerate_bestway"]'), 'focus');
        request.swap(next, { beforeSwap: () => document.getElementById('coupon-field').focus() });
        expect(focus).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(document.body);
    });

    test('a focus moved out of the cart before the swap stays there', () => {
        document.body.appendChild(cart({ outcome: 'rates', rates: RATES }));
        document.body.insertAdjacentHTML('beforeend', '<a id="elsewhere" href="#">x</a>');
        installEstimateMemory(document);
        document.getElementById('estimate_postcode').focus();
        const request = estimateRequest(form());
        request.swap(cart({ outcome: 'rates', rates: RATES }), { beforeSwap: () => document.getElementById('elsewhere').focus() });
        expect(document.activeElement).toBe(document.getElementById('elsewhere'));
    });

    test('the control focused in the estimator when the swap begins is the one that gets the focus back', () => {
        document.body.appendChild(cart({ outcome: 'rates', rates: RATES }));
        installEstimateMemory(document);
        document.getElementById('estimate_postcode').focus();
        const request = estimateRequest(form());
        request.swap(cart({ outcome: 'rates', rates: RATES, checked: 'tablerate_bestway' }), {
            beforeSwap: () => radio('flatrate_flatrate').focus(),
        });
        expect(document.activeElement).toBe(radio('flatrate_flatrate'));
    });

    test('installing twice listens once', () => {
        document.body.appendChild(cart({ outcome: 'rates', rates: RATES }));
        installEstimateMemory(document);
        installEstimateMemory(document);
        radio('flatrate_flatrate').focus();
        const request = estimateRequest(form());
        const next = cart({ outcome: 'rates', rates: RATES });
        const focus = vi.spyOn(next.querySelector('input[value="flatrate_flatrate"]'), 'focus');
        request.swap(next);
        expect(focus).toHaveBeenCalledTimes(1);
    });
});

describe('estimate memory: requests of other elements', () => {
    test.each([
        ['a quantity update', () => document.getElementById('hyperion-cart-form')],
        ['a coupon submit', () => document.getElementById('coupon-form')],
        ['the header state refresh', () => document.getElementById('header-state')],
    ])('%s that starts during an estimate leaves the destination saved and the focus on the rate', (_name, other) => {
        const current = cart({ outcome: 'rates', rates: RATES });
        current.insertAdjacentHTML('beforeend', '<form id="coupon-form"><input type="text" name="coupon_code"></form>');
        document.body.appendChild(current);
        document.body.insertAdjacentHTML('afterbegin', '<div id="header-state"></div>');
        installEstimateMemory(document);
        radio('tablerate_bestway').focus();
        const request = estimateRequest(form());
        estimateRequest(other());
        request.swap(cart({ outcome: 'rates', ...DESTINATION, regionId: '21', rates: RATES, checked: 'tablerate_bestway' }));
        expect(JSON.parse(localStorage.getItem(KEY))).toEqual(DESTINATION);
        expect(document.activeElement).toBe(radio('tablerate_bestway'));
    });
});

describe('estimate memory: the busy rate group', () => {
    const group = () => document.querySelector('[data-hyperion-cart-estimate-rates]');

    test('the rate group is busy while an estimate runs and its radios keep the focus', () => {
        document.body.appendChild(cart({ outcome: 'rates', rates: RATES, checked: 'flatrate_flatrate' }));
        installEstimateMemory(document);
        radio('tablerate_bestway').focus();
        const request = estimateRequest(form());
        expect(group().getAttribute('aria-busy')).toBe('true');
        expect(radio('tablerate_bestway').disabled).toBe(false);
        expect(document.activeElement).toBe(radio('tablerate_bestway'));
        request.swap(cart({ outcome: 'rates', rates: RATES, checked: 'tablerate_bestway' }));
        expect(group().hasAttribute('aria-busy')).toBe(false);
    });

    test('a failed estimate ends the busy state', () => {
        document.body.appendChild(cart({ outcome: 'rates', rates: RATES }));
        installEstimateMemory(document);
        estimateRequest(form()).fail();
        expect(group().hasAttribute('aria-busy')).toBe(false);
    });

    test('a newer estimate keeps the group busy when the replaced one ends', () => {
        document.body.appendChild(cart({ outcome: 'rates', rates: RATES }));
        installEstimateMemory(document);
        const older = estimateRequest(form());
        estimateRequest(form());
        older.fail();
        expect(group().getAttribute('aria-busy')).toBe('true');
    });

    test('an estimator without rates has nothing to mark busy', () => {
        document.body.appendChild(cart());
        installEstimateMemory(document);
        expect(() => estimateRequest(form())).not.toThrow();
        expect(document.querySelector('[aria-busy]')).toBeNull();
    });
});

describe('estimate memory: the last destination', () => {
    test('an estimate with rates stores the destination per store view', () => {
        document.body.appendChild(cart());
        installEstimateMemory(document);
        const request = estimateRequest(form());
        request.swap(cart({ outcome: 'rates', ...DESTINATION, regionId: '21', rates: RATES }));
        expect(JSON.parse(localStorage.getItem(KEY))).toEqual(DESTINATION);
        expect(Object.keys(localStorage)).toEqual([KEY]);
    });

    test('an estimate without rates and a swap that is no estimate store nothing', () => {
        document.body.appendChild(cart());
        installEstimateMemory(document);
        estimateRequest(form()).swap(cart({ outcome: 'empty', ...DESTINATION, regionId: '21' }));
        estimateRequest(document.getElementById('hyperion-cart-form')).swap(cart({ outcome: 'rates', ...DESTINATION, regionId: '21', rates: RATES }));
        expect(localStorage.getItem(KEY)).toBeNull();
    });

    test('an estimator without a destination gets the stored one back and sends no request', async () => {
        localStorage.setItem(KEY, JSON.stringify({ country_id: 'US', region_id: '21', region: '', postcode: '96813' }));
        document.body.appendChild(cart({ country: 'IT' }));
        await customElements.whenDefined('hyperion-region-select');
        // An htmx trigger on the country: the request it would issue asks htmx:confirm first.
        const confirmations = [];
        document.getElementById('estimate_country_id').addEventListener('change', (event) => {
            const confirm = new CustomEvent('htmx:confirm', { bubbles: true, cancelable: true, detail: { triggeringEvent: event, elt: form() } });
            form().dispatchEvent(confirm);
            confirmations.push(confirm.defaultPrevented);
        });

        installEstimateMemory(document);

        expect(readDestination(form())).toEqual(DESTINATION);
        // The region list is the one of the stored country.
        expect([...document.getElementById('estimate_region_id').options].map((option) => option.value)).toEqual(['', '12', '21']);
        expect(confirmations).toEqual([true]);
    });

    test('a shopper change of the country still sends its request', () => {
        document.body.appendChild(cart());
        installEstimateMemory(document);
        const country = document.getElementById('estimate_country_id');
        let prevented = null;
        country.addEventListener('change', (event) => {
            const confirm = new CustomEvent('htmx:confirm', { bubbles: true, cancelable: true, detail: { triggeringEvent: event } });
            form().dispatchEvent(confirm);
            prevented = confirm.defaultPrevented;
        });
        country.value = 'DE';
        country.dispatchEvent(new Event('change', { bubbles: true }));
        expect(prevented).toBe(false);
    });

    test.each([
        ['an estimator that already shows rates', { outcome: 'rates', ...DESTINATION, country_id: 'IT', country: 'IT', postcode: '00100' }],
        ['a postcode on the page', { postcode: '10115' }],
        ['another store view', { key: 'it_it' }],
    ])('nothing is put back into %s', (_name, options) => {
        localStorage.setItem(KEY, JSON.stringify(DESTINATION));
        document.body.appendChild(cart(options));
        const before = readDestination(form());
        installEstimateMemory(document);
        expect(readDestination(form())).toEqual(before);
    });

    test('nothing is put back over a field the shopper edited', () => {
        localStorage.setItem(KEY, JSON.stringify(DESTINATION));
        document.body.appendChild(cart({ country: 'IT' }));
        document.getElementById('estimate_country_id').value = 'DE';
        installEstimateMemory(document);
        expect(readDestination(form()).country_id).toBe('DE');
        expect(readDestination(form()).postcode).toBe('');
    });

    test('a cart swap that brings an empty estimator puts the destination back', () => {
        document.body.appendChild(cart({ outcome: 'rates', ...DESTINATION, regionId: '21', rates: RATES }));
        installEstimateMemory(document);
        localStorage.setItem(KEY, JSON.stringify(DESTINATION));
        estimateRequest(document.getElementById('hyperion-cart-form')).swap(cart());
        expect(readDestination(form())).toEqual(DESTINATION);
    });

    test('emptying the region and the postcode removes the entry', () => {
        localStorage.setItem(KEY, JSON.stringify(DESTINATION));
        document.body.appendChild(cart({ outcome: 'rates', ...DESTINATION, regionId: '21', rates: RATES }));
        installEstimateMemory(document);
        const postcode = document.getElementById('estimate_postcode');
        postcode.value = '';
        postcode.dispatchEvent(new Event('input', { bubbles: true }));
        expect(localStorage.getItem(KEY)).not.toBeNull();
        const region = document.getElementById('estimate_region_id');
        region.value = '';
        region.dispatchEvent(new Event('change', { bubbles: true }));
        expect(localStorage.getItem(KEY)).toBeNull();
    });

    test('a storage the browser refuses is ignored', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
        document.body.appendChild(cart());
        expect(() => installEstimateMemory(document)).not.toThrow();
        expect(() => estimateRequest(form()).swap(cart({ outcome: 'rates', ...DESTINATION, regionId: '21', rates: RATES }))).not.toThrow();
    });

    test.each([
        ['an empty key', ''],
        ['no key attribute', null],
    ])('an estimator with %s neither puts a destination back nor stores one', (_name, key) => {
        localStorage.setItem(KEY, JSON.stringify(DESTINATION));
        localStorage.setItem('hyperion_estimate_dest:', JSON.stringify(DESTINATION));
        document.body.appendChild(cart({ country: 'IT', key }));
        installEstimateMemory(document);
        expect(readDestination(form()).country_id).toBe('IT');
        expect(readDestination(form()).postcode).toBe('');

        localStorage.clear();
        estimateRequest(form()).swap(cart({ outcome: 'rates', ...DESTINATION, regionId: '21', rates: RATES, key }));
        expect(localStorage.length).toBe(0);
    });

    test.each([
        ['a region chosen from the list', { country: 'US', regionId: '12' }, { country_id: 'US', region_id: '12', region: '', postcode: '' }],
        ['a region typed as text', { country: 'DE', region: 'Bayern' }, { country_id: 'DE', region_id: '', region: 'Bayern', postcode: '' }],
    ])('a destination the server printed with %s and no postcode is not replaced', async (_name, options, printed) => {
        localStorage.setItem(KEY, JSON.stringify(DESTINATION));
        document.body.appendChild(cart(options));
        await customElements.whenDefined('hyperion-region-select');
        // The region control rebuilt the list with `defaultSelected`, which a
        // browser reflects as the `selected` attribute and happy-dom does not.
        for (const option of document.getElementById('estimate_region_id').options) {
            option.toggleAttribute('selected', option.selected);
        }
        installEstimateMemory(document);
        expect(readDestination(form())).toEqual(printed);
    });

    test('an estimator that will load the rates of a printed address on opening is not filled', () => {
        localStorage.setItem(KEY, JSON.stringify(DESTINATION));
        document.body.appendChild(cart({ country: 'IT', lazy: true }));
        installEstimateMemory(document);
        expect(readDestination(form()).country_id).toBe('IT');
    });

    test('a stored entry that is no destination is ignored', () => {
        localStorage.setItem(KEY, '{"country_id":42}');
        document.body.appendChild(cart({ country: 'IT' }));
        installEstimateMemory(document);
        expect(readDestination(form()).country_id).toBe('IT');
    });
});
