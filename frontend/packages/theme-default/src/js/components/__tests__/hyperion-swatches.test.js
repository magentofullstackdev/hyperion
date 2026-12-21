// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-swatches -- configurable product swatches; `defaultValues` (the
// options of a wish list or cart item's buy request) preselect on first
// render; the `stockNotices` records fill the `stock-target` element for
// the matched variant and give the change event its `state`.

import { describe, test, expect, vi } from 'vitest';
import '../hyperion-swatches.js';
import { HyperionSwatches } from '../swatches.js';
import { mount } from './helpers.js';

function config(extra = {}) {
    return {
        productId: '1',
        sku: 'HYP-TEE',
        currencyFormat: '$%s',
        attributes: {
            93: {
                id: '93', code: 'color', label: 'Color', position: '0',
                options: [
                    { id: '49', label: 'Black', products: ['11', '12'] },
                    { id: '50', label: 'Blue', products: ['13'] },
                ],
            },
            144: {
                id: '144', code: 'size', label: 'Size', position: '1',
                options: [
                    { id: '166', label: 'XS', products: ['11', '13'] },
                    { id: '167', label: 'S', products: ['12'] },
                ],
            },
        },
        optionPrices: {
            11: { finalPrice: { amount: 10 } },
            12: { finalPrice: { amount: 12 } },
            13: { finalPrice: { amount: 13 } },
        },
        images: {},
        index: {},
        swatches: {},
        ...extra,
    };
}

function fixture(cfg) {
    const form = document.createElement('form');
    form.id = 'product_addtocart_form';
    form.innerHTML = `
        <input type="hidden" name="super_attribute[93]" value="">
        <input type="hidden" name="super_attribute[144]" value="">
    `;
    document.body.appendChild(form);

    const price = document.createElement('span');
    price.id = 'hyperion-product-price';
    document.body.appendChild(price);

    const stock = document.createElement('p');
    stock.id = 'hyperion-variant-stock';
    stock.hidden = true;
    document.body.appendChild(stock);

    const el = document.createElement('hyperion-swatches');
    el.setAttribute('config', JSON.stringify(cfg));
    el.setAttribute('form-id', 'product_addtocart_form');
    el.setAttribute('price-target', '#hyperion-product-price');
    el.setAttribute('stock-target', '#hyperion-variant-stock');
    return { el, form, price, stock };
}

const checked = (el) => [...el.shadowRoot.querySelectorAll('[part="swatch-item"][aria-checked="true"]')]
    .map((button) => button.dataset.optionId);

describe('hyperion-swatches', () => {
    test('registers the custom element tag', () => {
        expect(customElements.get('hyperion-swatches')).toBeTypeOf('function');
    });

    test('renders without a selection when the config has no defaultValues', async () => {
        const { el, form } = fixture(config());
        await mount(el);
        expect(checked(el)).toEqual([]);
        expect(form.querySelector('[name="super_attribute[93]"]').value).toBe('');
    });

    test('defaultValues pre-select the options and sync inputs, price and change event', async () => {
        const { el, form, price } = fixture(config({ defaultValues: { 93: '49', 144: '167' } }));
        let detail = null;
        el.addEventListener('hyperion-swatch-change', (event) => { detail = event.detail; });
        await mount(el);

        expect(checked(el)).toEqual(['49', '167']);
        expect(form.querySelector('[name="super_attribute[93]"]').value).toBe('49');
        expect(form.querySelector('[name="super_attribute[144]"]').value).toBe('167');
        expect(price.textContent).toContain('$12.00');
        expect(detail).not.toBeNull();
        expect(detail.productId).toBe(12);
        expect(detail.superAttributes).toEqual({ 93: '49', 144: '167' });
    });

    test('skips a default that the other defaults make unreachable', async () => {
        // Blue only exists in XS: size S is dropped and XS, the one size left, is selected.
        const { el, form } = fixture(config({ defaultValues: { 93: '50', 144: '167' } }));
        await mount(el);
        expect(checked(el)).toEqual(['50', '166']);
        expect(form.querySelector('[name="super_attribute[144]"]').value).toBe('166');
    });

    test('a click after the defaults still changes the selection', async () => {
        const { el, form } = fixture(config({ defaultValues: { 93: '49', 144: '167' } }));
        await mount(el);
        el.shadowRoot.querySelector('[data-option-id="166"]').click();
        await el.updateComplete;
        expect(checked(el)).toEqual(['49', '166']);
        expect(form.querySelector('[name="super_attribute[144]"]').value).toBe('166');
    });

    test('server-filled hidden inputs (cart item edit) agree with the defaults', async () => {
        const { el, form } = fixture(config({ defaultValues: { 93: '50', 144: '166' } }));
        form.querySelector('[name="super_attribute[93]"]').value = '50';
        form.querySelector('[name="super_attribute[144]"]').value = '166';
        await mount(el);
        expect(checked(el)).toEqual(['50', '166']);
        expect(form.querySelector('[name="super_attribute[93]"]').value).toBe('50');
        expect(form.querySelector('[name="super_attribute[144]"]').value).toBe('166');
    });
});

describe('hyperion-swatches price format', () => {
    // Magento's price format of a German store view in euro.
    const german = {
        currencyFormat: '%s\u00a0€',
        priceFormat: {
            pattern: '%s\u00a0€', precision: 2, requiredPrecision: 2,
            decimalSymbol: ',', groupSymbol: '.', groupLength: 3, integerRequired: false,
        },
        optionPrices: {
            11: { finalPrice: { amount: 10 } },
            12: { finalPrice: { amount: 1234.5 }, oldPrice: { amount: 1300 } },
            13: { finalPrice: { amount: 13 } },
        },
    };

    async function pick(el, ...optionIds) {
        for (const id of optionIds) {
            el.shadowRoot.querySelector(`[data-option-id="${id}"]`).click();
            await el.updateComplete;
        }
    }

    test('after a pick the price uses the decimal comma and the group dot of the store view', async () => {
        const { el, price } = fixture(config(german));
        await mount(el);
        await pick(el, '49', '167');

        const [final, old] = [...price.querySelectorAll('span')].map((span) => span.textContent);
        expect(final).toBe('1.234,50\u00a0€');
        expect(old).toBe('1.300,00\u00a0€');
        expect(price.textContent).not.toContain('1234.50');
    });

    test('a price target gets the formatted variant price and nothing else', async () => {
        const { el, price } = fixture(config(german));
        price.innerHTML = '<span class="price">10,00\u00a0€</span>';
        await mount(el);
        await pick(el, '166', '50');

        expect(price.querySelector('meta')).toBeNull();
        expect(price.textContent).toBe('13,00\u00a0€');
    });

    test('a config without a price format keeps two decimals inside the currency pattern', async () => {
        const { el, price } = fixture(config());
        await mount(el);
        await pick(el, '49', '167');
        expect(price.textContent).toBe('$12.00');
    });
});

describe('hyperion-swatches stock notices', () => {
    const notices = { stockNotices: { 12: { state: 'low', text: 'Only 3 left' } } };

    test('the notice of the matched variant shows, another variant hides it again', async () => {
        const { el, stock } = fixture(config(notices));
        await mount(el);
        expect(stock.hidden).toBe(true);

        el.shadowRoot.querySelector('[data-option-id="49"]').click();
        await el.updateComplete;
        expect(stock.hidden).toBe(true); // Black alone matches two variants

        el.shadowRoot.querySelector('[data-option-id="167"]').click();
        await el.updateComplete;
        expect(stock.hidden).toBe(false);
        expect(stock.textContent).toBe('Only 3 left');

        el.shadowRoot.querySelector('[data-option-id="166"]').click();
        await el.updateComplete;
        expect(stock.hidden).toBe(true);
        expect(stock.textContent).toBe('');
    });

    test('defaults that resolve a low stock variant show the notice at mount', async () => {
        const { el, stock } = fixture(config({ ...notices, defaultValues: { 93: '49', 144: '167' } }));
        let detail = null;
        el.addEventListener('hyperion-swatch-change', (event) => { detail = event.detail; });
        await mount(el);
        expect(stock.hidden).toBe(false);
        expect(stock.textContent).toBe('Only 3 left');
        expect(detail.stockNotice).toBe('Only 3 left');
        expect(detail.state).toBe('low');
    });

    test('a back-ordered or preordered variant shows its sentence and gives its state to the change event', async () => {
        const { el, stock } = fixture(config({
            stockNotices: {
                12: { state: 'backorder', text: 'Available on backorder' },
                13: { state: 'preorder', text: 'Preorder: available from 9 January 2027' },
            },
        }));
        const states = [];
        el.addEventListener('hyperion-swatch-change', (event) => { states.push(event.detail.state); });
        await mount(el);

        el.shadowRoot.querySelector('[data-option-id="49"]').click();
        el.shadowRoot.querySelector('[data-option-id="167"]').click();
        await el.updateComplete;
        expect(stock.hidden).toBe(false);
        expect(stock.textContent).toBe('Available on backorder');

        el.shadowRoot.querySelector('[data-option-id="166"]').click();
        await el.updateComplete;
        expect(stock.hidden).toBe(true);
        expect(states.at(-1)).toBe('in_stock');
        el.shadowRoot.querySelector('[data-option-id="50"]').click();
        await el.updateComplete;
        expect(stock.hidden).toBe(false);
        expect(stock.textContent).toBe('Preorder: available from 9 January 2027');
        expect(states.at(-1)).toBe('preorder');
        expect(states).toContain('backorder');
    });

    test('a record with an empty sentence keeps the element hidden but still gives its state', async () => {
        const { el, stock } = fixture(config({ stockNotices: { 12: { state: 'backorder', text: '' } } }));
        let detail = null;
        el.addEventListener('hyperion-swatch-change', (event) => { detail = event.detail; });
        await mount(el);
        el.shadowRoot.querySelector('[data-option-id="49"]').click();
        el.shadowRoot.querySelector('[data-option-id="167"]').click();
        await el.updateComplete;
        expect(stock.hidden).toBe(true);
        expect(stock.textContent).toBe('');
        expect(detail.productId).toBe(12);
        expect(detail.state).toBe('backorder');
        expect(detail.stockNotice).toBe('');
    });

    test('a variant without a record and an incomplete selection are in stock for the change event', async () => {
        const { el } = fixture(config(notices));
        const details = [];
        el.addEventListener('hyperion-swatch-change', (event) => { details.push(event.detail); });
        await mount(el);
        el.shadowRoot.querySelector('[data-option-id="49"]').click();
        await el.updateComplete;
        el.shadowRoot.querySelector('[data-option-id="166"]').click();
        await el.updateComplete;
        expect(details.at(-1).productId).toBe(11);
        expect(details.at(-1).state).toBe('in_stock');
        expect(details.filter((detail) => detail.productId === null).every((detail) => detail.state === 'in_stock')).toBe(true);
    });

    test('a variant without a notice and a config without notices leave the element hidden', async () => {
        const { el, stock } = fixture(config());
        await mount(el);
        el.shadowRoot.querySelector('[data-option-id="49"]').click();
        el.shadowRoot.querySelector('[data-option-id="167"]').click();
        await el.updateComplete;
        expect(stock.hidden).toBe(true);
        expect(stock.textContent).toBe('');
    });

    test('without a stock-target nothing in the page is touched', async () => {
        const { el, stock } = fixture(config(notices));
        el.removeAttribute('stock-target');
        stock.textContent = 'untouched';
        await mount(el);
        el.shadowRoot.querySelector('[data-option-id="49"]').click();
        el.shadowRoot.querySelector('[data-option-id="167"]').click();
        await el.updateComplete;
        expect(stock.textContent).toBe('untouched');
        expect(stock.hidden).toBe(true);
    });
});

// A sparse matrix: Red comes in S and M, Blue only in L, Green in M and L.
function sparse(extra = {}) {
    return {
        productId: '7',
        currencyFormat: '$%s',
        attributes: {
            93: {
                id: '93', code: 'color', label: 'Color', position: '0',
                options: [
                    { id: '1', label: 'Red', products: ['21', '22'] },
                    { id: '2', label: 'Blue', products: ['23'] },
                    { id: '3', label: 'Green', products: ['24', '25'] },
                ],
            },
            144: {
                id: '144', code: 'size', label: 'Size', position: '1',
                options: [
                    { id: '10', label: 'S', products: ['21'] },
                    { id: '11', label: 'M', products: ['22', '24'] },
                    { id: '12', label: 'L', products: ['23', '25'] },
                ],
            },
        },
        optionPrices: {
            21: { finalPrice: { amount: 21 } },
            22: { finalPrice: { amount: 22 } },
            23: { finalPrice: { amount: 23 }, oldPrice: { amount: 30 } },
            24: { finalPrice: { amount: 24 } },
            25: { finalPrice: { amount: 25 } },
        },
        images: {
            21: [{ img: '/red-s.jpg', isMain: true }],
            23: [{ img: '/blue-l.jpg', isMain: true }],
        },
        index: {},
        swatches: { 93: { 1: { type: '1', value: '#ff0000' }, 2: { type: '1', value: '#0000ff' } } },
        ...extra,
    };
}

function sparseFixture(cfg = sparse(), { htmx = true } = {}) {
    document.body.innerHTML = `
        <form id="product_addtocart_form" ${htmx ? 'hx-post="/checkout/cart/add"' : 'action="/checkout/cart/updateItemOptions"'}>
            <input type="hidden" name="super_attribute[93]" value="">
            <input type="hidden" name="super_attribute[144]" value="">
        </form>
        <div id="hyperion-product-price"><span class="price">$20.00</span></div>
        <div data-hyperion-sticky-price><span class="price">$20.00</span></div>
        <p data-hyperion-sticky-variant></p>`;
    const el = document.createElement('hyperion-swatches');
    el.setAttribute('config', JSON.stringify(cfg));
    el.setAttribute('form-id', 'product_addtocart_form');
    el.setAttribute('price-target', '#hyperion-product-price, [data-hyperion-sticky-price]');
    el.setAttribute('summary-target', '[data-hyperion-sticky-variant]');
    el.setAttribute('select-label', 'Choose %1');
    return el;
}

const option = (el, id) => el.shadowRoot.querySelector(`[part="swatch-item"][data-option-id="${id}"]`);
const group = (el, attrId) => el.shadowRoot.querySelector(`[part="attribute-group"][data-attribute-id="${attrId}"]`);
const input = (attrId) => document.querySelector(`[name="super_attribute[${attrId}]"]`);

async function click(el, ...ids) {
    for (const id of ids) {
        option(el, id).click();
        await el.updateComplete;
    }
}

describe('hyperion-swatches selection on a sparse matrix', () => {
    test('a click on the selected option clears it and restores the base price and gallery', async () => {
        const el = sparseFixture();
        const updates = [];
        document.addEventListener('hyperion:gallery-update', (event) => updates.push(event.detail));
        await mount(el);
        await click(el, '1', '10');
        expect(checked(el)).toEqual(['1', '10']);
        expect(document.getElementById('hyperion-product-price').textContent).toBe('$21.00');

        await click(el, '10');
        expect(checked(el)).toEqual(['1']);
        expect(input(144).value).toBe('');
        expect(document.getElementById('hyperion-product-price').innerHTML).toBe('<span class="price">$20.00</span>');

        await click(el, '1');
        expect(checked(el)).toEqual([]);
        expect(input(93).value).toBe('');
        expect(updates.at(-1)).toEqual({ productId: 7, images: [] });
    });

    test('an unreachable option is focusable, marked unavailable and its pick clears the conflicting attribute', async () => {
        const el = sparseFixture();
        await mount(el);
        await click(el, '1', '10');

        const large = option(el, '12');
        expect(large.disabled).toBe(false);
        expect(large.getAttribute('aria-disabled')).toBe('true');
        expect(large.dataset.available).toBe('false');

        await click(el, '12');
        expect(checked(el)).toEqual(['12']);
        expect(input(93).value).toBe('');
        expect(input(144).value).toBe('12');
        expect(group(el, 93).querySelector('.selected-option')).toBeNull();
        expect(group(el, 93).querySelector('[aria-live]').textContent).toBe('Choose Color');
        expect(group(el, 144).querySelector('[aria-live]').textContent).toBe('L');
        // Blue and Green both come in L: no color is chosen for the shopper.
        expect(option(el, '2').getAttribute('aria-disabled')).toBeNull();
        expect(option(el, '1').getAttribute('aria-disabled')).toBe('true');
    });

    test('the only option left for an attribute is selected with the pick', async () => {
        const el = sparseFixture();
        let detail = null;
        el.addEventListener('hyperion-swatch-change', (event) => { detail = event.detail; });
        await mount(el);
        await click(el, '2');
        expect(checked(el)).toEqual(['2', '12']);
        expect(input(144).value).toBe('12');
        expect(detail.productId).toBe(23);
    });

    test('no child is resolved while an attribute is empty', async () => {
        const el = sparseFixture();
        let detail = null;
        el.addEventListener('hyperion-swatch-change', (event) => { detail = event.detail; });
        await mount(el);
        await click(el, '10');
        // S exists only in Red: Red is selected for the shopper and the child resolves.
        expect(detail.productId).toBe(21);
        await click(el, '1');
        expect(detail.productId).toBeNull();
        expect(detail.price).toBeNull();
    });

    test('the gallery update names the configurable product and carries the variant images', async () => {
        const el = sparseFixture();
        const updates = [];
        document.addEventListener('hyperion:gallery-update', (event) => updates.push(event.detail));
        await mount(el);
        await click(el, '2');
        expect(updates.at(-1).productId).toBe(7);
        expect(updates.at(-1).images[0].img).toBe('/blue-l.jpg');
        expect(updates.at(-1).images[0].sources).toEqual([]);
        expect(updates.at(-1).images[0].fullW).toBeNull();
        expect(updates.at(-1).images[0].fullH).toBeNull();
    });

    test('the candidates and the full size of a variant image reach the gallery', async () => {
        const sources = [
            { w: 400, url: '/blue-l-400.jpg', webp: '/blue-l-400.webp', avif: '/blue-l-400.avif' },
            { w: 800, url: '/blue-l-800.jpg', webp: '/blue-l-800.webp', avif: '' },
        ];
        const el = sparseFixture(sparse({
            images: { 23: [{ img: '/blue-l.jpg', full: '/blue-l-full.jpg', isMain: true, sources, fullW: 1600, fullH: 2000 }] },
        }));
        const updates = [];
        document.addEventListener('hyperion:gallery-update', (event) => updates.push(event.detail));
        await mount(el);
        await click(el, '2');
        const [image] = updates.at(-1).images;
        expect(image.sources).toEqual(sources);
        expect(image.fullW).toBe(1600);
        expect(image.fullH).toBe(2000);
    });

    test('image lists shared through image sets reach the gallery exactly like per child lists', async () => {
        const red = [{ img: '/red.jpg', full: '/red-full.jpg', isMain: true }, { img: '/red-back.jpg', position: '2' }];
        const blue = [{
            img: '/blue.jpg', isMain: true, fullW: 1600, fullH: 2000,
            sources: [{ w: 400, url: '/blue-400.jpg', webp: '/blue-400.webp', avif: '' }],
        }];
        const run = async (cfg) => {
            const updates = [];
            const listener = (event) => updates.push(event.detail);
            document.addEventListener('hyperion:gallery-update', listener);
            const el = sparseFixture(cfg);
            await mount(el);
            await click(el, '2', '1', '10', '11');
            document.removeEventListener('hyperion:gallery-update', listener);
            return updates;
        };
        const lists = await run(sparse({ images: { 21: red, 22: red, 23: blue } }));
        const sets = await run(sparse({ imageSets: [red, blue], images: { 21: 0, 22: 0, 23: 1 } }));
        expect(sets).toEqual(lists);
        expect(lists.at(-1).images.map((image) => image.img)).toEqual(['/red.jpg', '/red-back.jpg']);
        expect(lists.some((detail) => detail.images[0]?.fullW === 1600)).toBe(true);
    });

    test('an image index out of range or a malformed image entry gives the gallery no images', async () => {
        const el = sparseFixture(sparse({ imageSets: [[{ img: '/red.jpg' }]], images: { 21: 'red', 23: 4 } }));
        const updates = [];
        const listener = (event) => updates.push(event.detail);
        document.addEventListener('hyperion:gallery-update', listener);
        await mount(el);
        await click(el, '2');
        expect(updates.at(-1)).toEqual({ productId: 7, images: [] });
        await click(el, '1', '10');
        expect(updates.at(-1)).toEqual({ productId: 7, images: [] });
        document.removeEventListener('hyperion:gallery-update', listener);
    });

    test('every element of the price target list and the summary target follow the selection', async () => {
        const el = sparseFixture();
        await mount(el);
        await click(el, '2');
        const sticky = document.querySelector('[data-hyperion-sticky-price]');
        expect(document.getElementById('hyperion-product-price').textContent).toBe('$23.00 $30.00');
        expect(sticky.textContent).toBe('$23.00 $30.00');
        expect(document.querySelector('[data-hyperion-sticky-variant]').textContent).toBe('Blue / L');

        await click(el, '12');
        expect(sticky.innerHTML).toBe('<span class="price">$20.00</span>');
        expect(document.querySelector('[data-hyperion-sticky-variant]').textContent).toBe('Blue');
    });

    test('color chips get their color through the CSSOM, the markup carries it as data', async () => {
        const el = sparseFixture();
        await mount(el);
        const chip = option(el, '1').querySelector('.color-chip');
        expect(chip.dataset.chipColor).toBe('#ff0000');
        expect(chip.style.backgroundColor).not.toBe('');
        expect(option(el, '1').getAttribute('title')).toBeNull();
        expect(option(el, '1').getAttribute('aria-label')).toBeNull();
        expect(option(el, '1').textContent.trim()).toBe('Red');
    });
});

describe('hyperion-swatches keyboard model', () => {
    const tabStops = (el, attrId) => [...group(el, attrId).querySelectorAll('[part="swatch-item"]')]
        .filter((button) => button.getAttribute('tabindex') === '0')
        .map((button) => button.dataset.optionId);
    const key = (el, id, name) => option(el, id).dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true }));

    const press = (el, id, name, init = {}) => {
        const event = new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true, cancelable: true, ...init });
        option(el, id).dispatchEvent(event);
        return event;
    };
    const options = (el, attrId) => [...group(el, attrId).querySelectorAll('[part="swatch-item"]')];

    test('each attribute is a required radio group named by its label, with one tab stop', async () => {
        const el = sparseFixture();
        await mount(el);
        const color = group(el, 93);
        expect(color.getAttribute('role')).toBe('radiogroup');
        expect(color.tagName).not.toBe('FIELDSET');
        const labelId = color.getAttribute('aria-labelledby');
        expect(el.shadowRoot.getElementById(labelId).textContent).toBe('Color');
        expect(color.getAttribute('aria-label')).toBeNull();
        expect(el.shadowRoot.getElementById(color.getAttribute('aria-describedby'))?.getAttribute('part')).toBe('message');
        expect(color.getAttribute('aria-required')).toBe('true');
        expect(group(el, 144).getAttribute('aria-required')).toBe('true');
        expect(tabStops(el, 93)).toEqual(['1']);
        expect(tabStops(el, 144)).toEqual(['10']);

        await click(el, '3');
        expect(tabStops(el, 93)).toEqual(['3']);
    });

    test('every option is a radio button whose aria-checked follows the selection, without aria-pressed', async () => {
        const el = sparseFixture();
        await mount(el);
        const all = [...el.shadowRoot.querySelectorAll('[part="swatch-item"]')];
        expect(all).toHaveLength(6);
        for (const button of all) {
            expect(button.localName).toBe('button');
            expect(button.getAttribute('type')).toBe('button');
            expect(button.getAttribute('role')).toBe('radio');
            expect(button.getAttribute('aria-checked')).toBe('false');
            expect(button.hasAttribute('aria-pressed')).toBe(false);
        }

        await click(el, '3');
        expect(options(el, 93).map((button) => button.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true']);
        expect(el.shadowRoot.querySelector('[aria-pressed]')).toBeNull();

        // A second activation of the chosen option clears the attribute again.
        await click(el, '3');
        expect(options(el, 93).map((button) => button.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false']);
    });

    test('ArrowDown and ArrowUp move the focus and the tab stop without choosing', async () => {
        const el = sparseFixture();
        const changes = [];
        el.addEventListener('hyperion-swatch-change', (event) => changes.push(event.detail));
        await mount(el);
        changes.length = 0;
        option(el, '1').focus();

        expect(press(el, '1', 'ArrowDown').defaultPrevented).toBe(true);
        await el.updateComplete;
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('2');
        expect(tabStops(el, 93)).toEqual(['2']);

        press(el, '2', 'ArrowDown');
        press(el, '3', 'ArrowDown');
        await el.updateComplete;
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('1');

        expect(press(el, '1', 'ArrowUp').defaultPrevented).toBe(true);
        await el.updateComplete;
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('3');
        expect(tabStops(el, 93)).toEqual(['3']);

        expect(checked(el)).toEqual([]);
        expect(changes).toEqual([]);
        expect(input(93).value).toBe('');
    });

    test('Space and Enter are left to the option button, whose activation chooses the option', async () => {
        const el = sparseFixture();
        await mount(el);
        option(el, '2').focus();
        for (const name of [' ', 'Enter']) {
            expect(press(el, '2', name).defaultPrevented).toBe(false);
        }
        await el.updateComplete;
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('2');
        expect(checked(el)).toEqual([]);

        // The click the browser makes of Space or Enter on a button.
        await click(el, '2');
        expect(checked(el)).toEqual(['2', '12']);
        expect(option(el, '2').getAttribute('aria-checked')).toBe('true');
        expect(input(93).value).toBe('2');
    });

    test('an unavailable option is aria-disabled, never disabled, and the arrows still reach it', async () => {
        const el = sparseFixture();
        await mount(el);
        await click(el, '1');
        const large = option(el, '12');
        expect(large.getAttribute('aria-disabled')).toBe('true');
        expect(large.disabled).toBe(false);
        expect(large.getAttribute('role')).toBe('radio');
        expect(large.getAttribute('aria-checked')).toBe('false');

        option(el, '11').focus();
        press(el, '11', 'ArrowDown');
        await el.updateComplete;
        expect(el.shadowRoot.activeElement).toBe(large);
        expect(tabStops(el, 144)).toEqual(['12']);
    });

    test('ArrowRight, ArrowLeft, Home and End move the focus and the tab stop inside a group', async () => {
        const el = sparseFixture();
        await mount(el);
        option(el, '1').focus();

        key(el, '1', 'ArrowRight');
        await el.updateComplete;
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('2');
        expect(tabStops(el, 93)).toEqual(['2']);

        key(el, '2', 'End');
        await el.updateComplete;
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('3');

        key(el, '3', 'ArrowRight');
        await el.updateComplete;
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('1');

        key(el, '1', 'ArrowLeft');
        await el.updateComplete;
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('3');

        key(el, '3', 'Home');
        await el.updateComplete;
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('1');
        expect(tabStops(el, 93)).toEqual(['1']);
        expect(checked(el)).toEqual([]);
    });

    test('an arrow, Home or End with Alt, Ctrl or Meta stays the browser\'s', async () => {
        const el = sparseFixture();
        await mount(el);
        option(el, '1').focus();
        for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
            for (const name of ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End']) {
                const event = new KeyboardEvent('keydown', { key: name, [modifier]: true, bubbles: true, composed: true, cancelable: true });
                option(el, '1').dispatchEvent(event);
                expect(event.defaultPrevented).toBe(false);
            }
        }
        await el.updateComplete;
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('1');
        expect(tabStops(el, 93)).toEqual(['1']);
    });
});

describe('hyperion-swatches hand-over to a gallery that connects later', () => {
    const request = (productId) => document.dispatchEvent(new CustomEvent('hyperion:gallery-request', { detail: { productId } }));
    const listen = () => {
        const updates = [];
        const listener = (event) => updates.push(event.detail);
        document.addEventListener('hyperion:gallery-update', listener);
        return { updates, stop: () => document.removeEventListener('hyperion:gallery-update', listener) };
    };

    test('a preselected variant is announced again when a gallery asks for it', async () => {
        const el = sparseFixture(sparse({ defaultValues: { 93: '2' } }));
        await mount(el);
        const { updates, stop } = listen();
        request(7);
        stop();
        expect(updates).toHaveLength(1);
        expect(updates[0].productId).toBe(7);
        expect(updates[0].images.map((image) => image.img)).toEqual(['/blue-l.jpg']);
    });

    test('nothing is sent without a selection or to the gallery of another product', async () => {
        const el = sparseFixture();
        await mount(el);
        const { updates, stop } = listen();
        request(7);
        await click(el, '2');
        updates.length = 0;
        request(8);
        stop();
        expect(updates).toEqual([]);
    });

    test('swatches that leave the page stop answering', async () => {
        const el = sparseFixture(sparse({ defaultValues: { 93: '2' } }));
        await mount(el);
        el.remove();
        const { updates, stop } = listen();
        request(7);
        stop();
        expect(updates).toEqual([]);
    });
});

describe('hyperion-swatches forced colors', () => {
    const cssText = () => [].concat(HyperionSwatches.styles).map((style) => style.cssText).join('\n');

    test('a checked color or image chip keeps a Highlight outline the focus outline does not replace', () => {
        const css = cssText();
        const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
        expect(forced).toMatch(/\[aria-checked="true"\] \.color-chip\s*\{\s*outline:\s*2px solid Highlight;/);
        expect(forced).toMatch(/\[aria-checked="true"\]\s*\{\s*outline:\s*2px solid Highlight;/);
        expect(css).not.toContain('aria-pressed');
    });
});

describe('hyperion-swatches deep links and config parsing', () => {
    const at = (url) => window.history.replaceState(null, '', url);

    test('the hash of core\'s format preselects the options at first render', async () => {
        at('/tee.html#93=3&144=11');
        try {
            const el = sparseFixture();
            await mount(el);
            expect(checked(el)).toEqual(['3', '11']);
            expect(input(93).value).toBe('3');
            expect(document.getElementById('hyperion-product-price').textContent).toBe('$24.00');
        } finally {
            at('/');
        }
    });

    test('the query names an attribute by its code', async () => {
        at('/tee.html?size=10');
        try {
            const el = sparseFixture();
            await mount(el);
            expect(checked(el)).toEqual(['1', '10']);
        } finally {
            at('/');
        }
    });

    test('a malformed hash is ignored', async () => {
        at('/tee.html#93=%E0%A4%A&144=%');
        try {
            const el = sparseFixture();
            await mount(el);
            expect(checked(el)).toEqual([]);
        } finally {
            at('/');
        }
    });

    // The variant links of the MageOS_ShoppingFeed module: the product page
    // sets `preselect-from-url` when that module is enabled.
    describe('with preselect-from-url', () => {
        const feedFixture = (cfg) => {
            const el = cfg ? sparseFixture(cfg) : sparseFixture();
            el.setAttribute('preselect-from-url', '');
            return el;
        };

        test('the hash form preselects the variant and its price', async () => {
            at('/tee.html?aid=24#93=3&144=11');
            try {
                const el = feedFixture();
                await mount(el);
                expect(checked(el)).toEqual(['3', '11']);
                expect(input(144).value).toBe('11');
                expect(document.getElementById('hyperion-product-price').textContent).toBe('$24.00');
            } finally {
                at('/');
            }
        });

        test('the query names an attribute by its id when the link has no hash', async () => {
            at('/tee.html?93=2&144=12');
            try {
                const el = feedFixture();
                await mount(el);
                expect(checked(el)).toEqual(['2', '12']);
                expect(document.getElementById('hyperion-product-price').textContent).toContain('$23.00');
            } finally {
                at('/');
            }
        });

        test('a hash wins over the query by id', async () => {
            at('/tee.html?93=2&144=12#93=1');
            try {
                const el = feedFixture();
                await mount(el);
                expect(checked(el)).toEqual(['1']);
            } finally {
                at('/');
            }
        });

        test('an unknown or non numeric option is ignored', async () => {
            at('/tee.html?93=999&144=1%20OR%201');
            try {
                const el = feedFixture();
                await mount(el);
                expect(checked(el)).toEqual([]);
                expect(input(93).value).toBe('');
            } finally {
                at('/');
            }
        });

        test('malformed encoding is ignored', async () => {
            at('/tee.html?93=%E0%A4%A&144=%');
            try {
                const el = feedFixture();
                await mount(el);
                expect(checked(el)).toEqual([]);
            } finally {
                at('/');
            }
        });

        test('the options of a cart line being edited win over the link', async () => {
            at('/tee.html?93=2&144=12');
            try {
                const el = feedFixture(sparse({ defaultValues: { 93: '1', 144: '10' } }));
                await mount(el);
                expect(checked(el)).toEqual(['1', '10']);
            } finally {
                at('/');
            }
        });
    });

    test('the query by attribute id is not read without preselect-from-url', async () => {
        at('/tee.html?93=2&144=12');
        try {
            const el = sparseFixture();
            await mount(el);
            expect(checked(el)).toEqual([]);
        } finally {
            at('/');
        }
    });

    test('tiles do not read the page URL', async () => {
        at('/women.html?color=2');
        try {
            const el = sparseFixture();
            el.setAttribute('compact', '');
            await mount(el);
            expect(checked(el)).toEqual([]);
        } finally {
            at('/');
        }
    });

    test('the config is parsed once', async () => {
        const cfg = JSON.stringify(sparse());
        const spy = vi.spyOn(JSON, 'parse');
        try {
            const el = sparseFixture();
            el.setAttribute('config', cfg);
            await mount(el);
            await click(el, '1', '10');
            expect(spy.mock.calls.filter(([text]) => text === cfg).length).toBe(1);
        } finally {
            spy.mockRestore();
        }
    });
});

describe('hyperion-swatches inline validation', () => {
    const configRequest = (form) => {
        const event = new CustomEvent('htmx:configRequest', { bubbles: true, cancelable: true, detail: { elt: form } });
        form.dispatchEvent(event);
        return event;
    };

    test('a request with an empty attribute is canceled and the first empty group is focused and described', async () => {
        const el = sparseFixture();
        await mount(el);
        await click(el, '1');
        const form = document.getElementById('product_addtocart_form');

        const event = configRequest(form);
        await el.updateComplete;
        expect(event.defaultPrevented).toBe(true);
        const size = group(el, 144);
        expect(size.getAttribute('aria-invalid')).toBe('true');
        expect(group(el, 93).getAttribute('aria-invalid')).toBeNull();
        const message = el.shadowRoot.getElementById(size.getAttribute('aria-describedby'));
        expect(message.textContent).toBe('Choose Size');
        expect(message.classList.contains('sr-only')).toBe(false);
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('10');

        await click(el, '11');
        expect(size.getAttribute('aria-invalid')).toBeNull();
        expect(message.textContent).toBe('');
        expect(configRequest(form).defaultPrevented).toBe(false);
    });

    test('every group reserves its message line on the product page, a tile speaks it only', async () => {
        const el = sparseFixture();
        await mount(el);
        const lines = [...el.shadowRoot.querySelectorAll('[part="message"]')];
        expect(lines.length).toBe(2);
        expect(lines.every((line) => !line.classList.contains('sr-only'))).toBe(true);

        el.setAttribute('compact', '');
        await el.updateComplete;
        expect([...el.shadowRoot.querySelectorAll('[part="message"]')].every((line) => line.classList.contains('sr-only'))).toBe(true);
    });

    test('a form htmx does not drive is stopped at submit', async () => {
        const el = sparseFixture(sparse(), { htmx: false });
        await mount(el);
        const form = document.getElementById('product_addtocart_form');
        const event = new Event('submit', { bubbles: true, cancelable: true });
        form.dispatchEvent(event);
        await el.updateComplete;
        expect(event.defaultPrevented).toBe(true);
        expect(group(el, 93).getAttribute('aria-invalid')).toBe('true');
        expect(el.shadowRoot.activeElement?.dataset.optionId).toBe('1');
    });

    test('a submit fills an attribute that has a single option left before the request is built', async () => {
        const cfg = sparse();
        cfg.attributes[93].options = [{ id: '1', label: 'Red', products: ['21', '22'] }];
        const el = sparseFixture(cfg, { htmx: false });
        await mount(el);
        await click(el, '11');
        expect(input(93).value).toBe('1');

        await click(el, '11', '1');
        expect(input(93).value).toBe('');
        const form = document.getElementById('product_addtocart_form');
        const event = new Event('submit', { bubbles: true, cancelable: true });
        form.dispatchEvent(event);
        await el.updateComplete;
        expect(input(93).value).toBe('1');
        expect(event.defaultPrevented).toBe(true);
        expect(group(el, 144).getAttribute('aria-invalid')).toBe('true');
    });

    test('a submit of another form is left alone', async () => {
        const el = sparseFixture(sparse(), { htmx: false });
        await mount(el);
        const other = document.createElement('form');
        document.body.appendChild(other);
        const event = new Event('submit', { bubbles: true, cancelable: true });
        other.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
    });
});

describe('hyperion-swatches price box lines', () => {
    test('the tier prices of the variant replace the server list and come back without a variant', async () => {
        const cfg = sparse();
        cfg.optionPrices[21].tierPrices = [{ qty: 2, price: 19, percentage: 10 }, { qty: 5, price: 18, percentage: 0 }];
        const el = sparseFixture(cfg);
        el.setAttribute('tier-price-label', 'Buy %1 for %2 each');
        el.setAttribute('tier-save-label', 'save %1%');
        const tiers = document.createElement('div');
        tiers.setAttribute('data-hyperion-tier-prices', '');
        tiers.innerHTML = '<p>server</p>';
        document.body.appendChild(tiers);
        await mount(el);

        await click(el, '10');
        const items = [...tiers.querySelectorAll('li')].map((li) => li.textContent);
        expect(items).toEqual(['Buy 2 for $19.00 each save 10%', 'Buy 5 for $18.00 each']);

        await click(el, '10');
        expect(tiers.innerHTML).toBe('<p>server</p>');
        await click(el, '11');
        expect(tiers.innerHTML).toBe('');
    });

    test('a price box with an amount excluding tax gets both lines', async () => {
        const cfg = sparse();
        cfg.optionPrices[21] = { finalPrice: { amount: 25.2 }, basePrice: { amount: 21 } };
        const el = sparseFixture(cfg);
        document.getElementById('hyperion-product-price').innerHTML = '<span class="price-container">'
            + '<span data-price-type="finalPrice" data-label="Incl. Tax" class="price-wrapper price-including-tax"><span class="price">$24.00</span></span>'
            + '<span data-price-type="basePrice" data-label="Excl. Tax" class="price-wrapper price-excluding-tax"><span class="price">$20.00</span></span>'
            + '</span>';
        await mount(el);
        await click(el, '10');
        const target = document.getElementById('hyperion-product-price');
        expect(target.querySelector('span').textContent).toBe('$25.20');
        expect(target.querySelector('[data-hyperion-price-excl-tax]').textContent).toBe('Excl. Tax: $21.00');
    });
});

describe('hyperion-swatches compact config', () => {
    // What SwatchConfig keeps for a tile: no oldPrice without a discount, no
    // basePrice equal to the final price, no tier prices, one image without
    // `isMain`, no swatch entry for a text swatch equal to its label.
    const compact = () => sparse({
        optionPrices: {
            21: { finalPrice: { amount: 21 } },
            22: { finalPrice: { amount: 22 } },
            23: { finalPrice: { amount: 23 }, oldPrice: { amount: 30 } },
            24: { finalPrice: { amount: 24 } },
            25: { finalPrice: { amount: 25 } },
        },
        images: { 21: [{ img: '/red-s-tile.jpg' }], 23: [{ img: '/blue-l-tile.jpg', caption: 'Blue tee' }] },
        weee: { 21: [{ label: 'Eco fee', amount: 1, amountInclTax: 1.2 }] },
    });

    function tile(cfg) {
        document.body.innerHTML = `
            <article>
                <form id="hyperion-atc-7" hx-post="/checkout/cart/add">
                    <input type="hidden" name="super_attribute[93]" value="">
                    <input type="hidden" name="super_attribute[144]" value="">
                </form>
                <picture><source type="image/webp" srcset="/base.webp"><img data-tile-image src="/base.jpg" alt="Tee"></picture>
                <div id="hyperion-tile-price-7"><span class="price">$20.00</span></div>
            </article>`;
        const el = document.createElement('hyperion-swatches');
        el.setAttribute('compact', '');
        el.setAttribute('config', JSON.stringify(cfg));
        el.setAttribute('form-id', 'hyperion-atc-7');
        el.setAttribute('price-target', '#hyperion-tile-price-7');
        document.querySelector('article').appendChild(el);
        return el;
    }

    test('prices fall back: no old price is no strike, no base price is the final price', async () => {
        const el = tile(compact());
        await el.updateComplete;
        await click(el, '1', '10');
        const price = document.getElementById('hyperion-tile-price-7');
        expect(price.textContent).toBe('$21.00');
        expect(price.querySelector('.line-through')).toBeNull();
        expect(el._getBasePriceAmount('21')).toBe(21);
        expect(el._getTierPrices('21')).toEqual([]);

        await click(el, '2');
        expect(price.textContent).toBe('$23.00 $30.00');
    });

    test('the first image stands in for the main one and the base picture comes back on deselect', async () => {
        const el = tile(compact());
        await el.updateComplete;
        const img = document.querySelector('[data-tile-image]');
        await click(el, '2');
        expect(img.getAttribute('src')).toBe('/blue-l-tile.jpg');
        expect(img.alt).toBe('Blue tee');
        expect(document.querySelector('picture source')).toBeNull();
        expect(el._getImagesForProduct('23')[0].isMain).toBe(true);

        await click(el, '2', '12');
        expect(img.getAttribute('src')).toBe('/base.jpg');
        expect(img.alt).toBe('Tee');
        expect(document.querySelector('picture source')).not.toBeNull();
    });

    test('a text option without a swatch entry shows its label', async () => {
        const el = tile(compact());
        await el.updateComplete;
        expect(option(el, '11').textContent.trim()).toBe('M');
    });

    test('the tile validates its own form', async () => {
        const el = tile(compact());
        await el.updateComplete;
        const form = document.getElementById('hyperion-atc-7');
        const event = new CustomEvent('htmx:configRequest', { bubbles: true, cancelable: true, detail: { elt: form } });
        form.dispatchEvent(event);
        await el.updateComplete;
        expect(event.defaultPrevented).toBe(true);
        expect(group(el, 93).querySelector('[part="message"]').textContent).toBe('Select Color');
    });
});

describe('hyperion-swatches contrast and announcements', () => {
    const cssText = () => [].concat(HyperionSwatches.styles).map((style) => style.cssText).join('\n');
    const rule = (css, selector) => {
        const start = css.indexOf(`${selector} {`);
        return start === -1 ? '' : css.slice(start, css.indexOf('}', start));
    };

    test('a color chip draws its boundary in the field color', () => {
        const chip = rule(cssText(), '[part="swatch-item"] .color-chip');
        expect(chip).toMatch(/border:\s*1px solid var\(--swatch-chip-border-color\)/);
        expect(cssText()).toMatch(/--swatch-chip-border-color:\s*rgb\(var\(--color-field\)\)/);
    });

    test('the name of the chosen option keeps the full text color', () => {
        const selected = rule(cssText(), '[part="attribute-label"] .selected-option');
        expect(selected).not.toBe('');
        expect(selected).not.toMatch(/opacity/);
    });

    test('a color pick that keeps the price does not write the price box again', async () => {
        const { el, price } = fixture(config({
            optionPrices: { 11: { finalPrice: { amount: 10 } }, 12: { finalPrice: { amount: 12 } }, 13: { finalPrice: { amount: 10 } } },
        }));
        await mount(el);
        el.shadowRoot.querySelector('[data-option-id="166"]').click();
        el.shadowRoot.querySelector('[data-option-id="49"]').click();
        await el.updateComplete;
        expect(price.textContent).toContain('$10.00');
        const writes = [];
        const observer = new MutationObserver((records) => writes.push(...records));
        observer.observe(price, { childList: true, characterData: true, subtree: true });
        el.shadowRoot.querySelector('[data-option-id="50"]').click();
        await el.updateComplete;
        writes.push(...observer.takeRecords());
        expect(el._currentProductId).toBe('13');
        expect(writes).toHaveLength(0);
        expect(price.textContent).toContain('$10.00');
        observer.disconnect();
    });
});
