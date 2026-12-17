// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-rma-form tests.
//
// The element enhances the server-rendered return request form and comment
// form of the optional MageOS_RMA module. The tests cover the contract the
// module's controllers read (field names, the attachments JSON, the form
// key of the upload), the item loading when the order changes, the file
// limits, the alert lines and the comment submit.

import { describe, test, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import '../hyperion-rma-form.js';
import { FORBIDDEN_PALETTE_REGEX, HEX_COLOR_REGEX } from './helpers.js';

const SOURCE_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'rma-form.js');
const SOURCE = readFileSync(SOURCE_PATH, 'utf8');

const LABELS = {
    selectOrder: 'Select an order to see available items.',
    loading: 'Loading items...',
    empty: 'No items available for return in this order.',
    loadError: 'An error occurred while loading order items.',
    items: 'Items to Return',
    select: 'Select',
    product: 'Product',
    sku: 'SKU',
    quantity: 'Quantity',
    condition: 'Condition',
    conditionPlaceholder: '-- Select --',
    max: 'max',
    selectItem: 'Please select at least one item to return.',
    typeNotAllowed: 'File type not allowed: %1',
    tooLarge: 'File "%1" exceeds the maximum allowed size.',
    maxFiles: 'Maximum number of files reached (%1).',
    uploading: 'Uploading %1...',
    uploadFailed: 'Upload failed.',
    remove: 'Remove',
    uploaded: '%1 was uploaded.',
    removed: '%1 was removed.',
    loaded: 'The items are listed below.',
    commentFailed: 'Could not save comment.',
};

const CUSTOMER_CONFIG = {
    itemsAjaxUrl: 'https://shop.test/rma/customer/orderItems/',
    conditions: [{ value: 1, label: 'Damaged' }, { value: 2, label: 'Opened' }],
    preloadOrderId: null,
    uploadUrl: 'https://shop.test/rma/customer_attachment/upload/',
    allowedExtensions: 'jpg,png,pdf',
    maxFileSize: 1,
    maxFiles: 2,
};

const ITEMS = [
    { order_item_id: 11, name: 'Fusion Backpack', sku: '24-MB02', qty_ordered: 2, qty_already_requested: 0, qty_available: 2, is_eligible: true, disabled_reason: '' },
    { order_item_id: 12, name: 'Driven Backpack', sku: '24-WB03', qty_ordered: 1, qty_already_requested: 0, qty_available: 0, is_eligible: false, disabled_reason: 'Return period expired on Dec 1, 2026' },
];

function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

function attr(value) {
    return JSON.stringify(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function createMarkup({ config = CUSTOMER_CONFIG, withSelect = true, preselect = '' } = {}) {
    const options = ['<option value="">-- Select an order --</option>',
        `<option value="7"${preselect === '7' ? ' selected' : ''}>#000000007</option>`,
        `<option value="8"${preselect === '8' ? ' selected' : ''}>#000000008</option>`].join('');
    const order = withSelect
        ? `<select id="rma-order" name="order_id" required aria-describedby="rma-alert" data-hyperion-rma-order>${options}</select>`
        : '<input type="hidden" name="order_id" value="9">';
    const files = config.uploadUrl
        ? `<input type="file" id="rma-files" multiple aria-describedby="rma-files-alert" data-hyperion-rma-file>
           <p id="rma-files-alert" role="alert" data-hyperion-rma-file-alert></p>
           <ul data-hyperion-rma-files></ul>
           <input type="hidden" name="attachments" value="[]" data-hyperion-rma-attachments>`
        : '';
    return `<hyperion-rma-form mode="create" config="${attr(config)}" labels="${attr(LABELS)}">
        <form action="https://shop.test/rma/customer/save/" method="post">
            <input type="hidden" name="form_key" value="fk123">
            ${order}
            <p role="status" data-hyperion-rma-items-status>${LABELS.selectOrder}</p>
            <div data-hyperion-rma-items></div>
            <p id="rma-alert" role="alert" data-hyperion-rma-alert></p>
            <select name="reason_id"><option value="1" selected>Damaged</option></select>
            <select name="resolution_type_id"><option value="1" selected>Return</option></select>
            ${files}
            <button type="submit" data-hyperion-rma-submit>Confirm withdrawal</button>
        </form>
    </hyperion-rma-form>`;
}

async function mountMarkup(markup) {
    document.body.innerHTML = markup;
    const el = document.body.querySelector('hyperion-rma-form');
    await el.updateComplete;
    return el;
}

async function chooseOrder(el, value) {
    const select = el.querySelector('[data-hyperion-rma-order]');
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
}

function makeFile(name, size = 10) {
    const file = new File(['x'], name, { type: 'application/octet-stream' });
    Object.defineProperty(file, 'size', { value: size });
    return file;
}

describe('hyperion-rma-form -- order items', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    test('renders nothing and requests nothing until an order is chosen', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        const el = await mountMarkup(createMarkup());
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(el.querySelector('[data-hyperion-rma-item]')).toBeNull();
        expect(el.querySelector('[data-hyperion-rma-items-status]').textContent).toBe(LABELS.selectOrder);
    });

    test('loads the items of the chosen order and names every field as the Save controller reads it', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ items: ITEMS }));
        const el = await mountMarkup(createMarkup());
        await chooseOrder(el, '7');
        await vi.waitFor(() => expect(el.querySelectorAll('[data-hyperion-rma-item]').length).toBe(2));

        const [url, init] = fetchSpy.mock.calls[0];
        expect(new URL(url).pathname).toBe('/rma/customer/orderItems/');
        expect(new URL(url).searchParams.get('order_id')).toBe('7');
        expect(init.headers['X-Requested-With']).toBe('XMLHttpRequest');

        const row = el.querySelector('[data-hyperion-rma-item="11"]');
        expect(row.querySelector('[data-hyperion-rma-item-select]').getAttribute('name')).toBe('items[11][selected]');
        expect(row.querySelector('[data-hyperion-rma-item-select]').value).toBe('1');
        const qty = row.querySelector('[data-hyperion-rma-item-qty]');
        expect(qty.getAttribute('name')).toBe('items[11][qty_requested]');
        expect(qty.getAttribute('max')).toBe('2');
        expect(qty.getAttribute('min')).toBe('1');
        const condition = row.querySelector('[data-hyperion-rma-item-condition]');
        expect(condition.getAttribute('name')).toBe('items[11][condition_id]');
        expect([...condition.options].map((option) => option.value)).toEqual(['', '1', '2']);
        expect(el.querySelector('[data-hyperion-rma-items-status]').textContent).toBe(LABELS.loaded);
    });

    test('a row posts its quantity and condition only once it is selected', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ items: ITEMS }));
        const el = await mountMarkup(createMarkup());
        await chooseOrder(el, '7');
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-rma-item="11"]')).not.toBeNull());

        const row = el.querySelector('[data-hyperion-rma-item="11"]');
        expect(row.querySelector('[data-hyperion-rma-item-qty]').disabled).toBe(true);
        expect(row.querySelector('[data-hyperion-rma-item-condition]').disabled).toBe(true);
        const checkbox = row.querySelector('[data-hyperion-rma-item-select]');
        checkbox.checked = true;
        checkbox.dispatchEvent(new Event('change', { bubbles: true }));
        await el.updateComplete;
        expect(row.querySelector('[data-hyperion-rma-item-qty]').disabled).toBe(false);
        expect(row.querySelector('[data-hyperion-rma-item-condition]').disabled).toBe(false);
    });

    test('an item that cannot be returned is disabled and says why', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ items: ITEMS }));
        const el = await mountMarkup(createMarkup());
        await chooseOrder(el, '7');
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-rma-item="12"]')).not.toBeNull());
        const row = el.querySelector('[data-hyperion-rma-item="12"]');
        const checkbox = row.querySelector('[data-hyperion-rma-item-select]');
        expect(checkbox.disabled).toBe(true);
        const reason = row.querySelector('[data-hyperion-rma-item-reason]');
        expect(reason.textContent).toBe('Return period expired on Dec 1, 2026');
        expect(checkbox.getAttribute('aria-describedby')).toBe(reason.id);
    });

    test('a reply that a later order change superseded is dropped', async () => {
        let releaseFirst;
        vi.spyOn(globalThis, 'fetch')
            .mockImplementationOnce(() => new Promise((resolveFirst) => { releaseFirst = resolveFirst; }))
            .mockResolvedValueOnce(jsonResponse({ items: [ITEMS[0]] }));
        const el = await mountMarkup(createMarkup());
        await chooseOrder(el, '7');
        await chooseOrder(el, '8');
        await vi.waitFor(() => expect(el.querySelectorAll('[data-hyperion-rma-item]').length).toBe(1));
        releaseFirst(jsonResponse({ items: ITEMS }));
        await new Promise((done) => setTimeout(done, 0));
        await el.updateComplete;
        expect(el.querySelectorAll('[data-hyperion-rma-item]').length).toBe(1);
    });

    test('an order chosen by the server is loaded at start', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ items: ITEMS }));
        // Built detached: the test DOM reads the `selected` attribute of a
        // parsed option list wrongly, so the server's choice is set as a value
        // before the element is connected.
        const holder = document.createElement('div');
        holder.innerHTML = createMarkup({ preselect: '8' });
        holder.querySelector('[data-hyperion-rma-order]').value = '8';
        const el = holder.querySelector('hyperion-rma-form');
        document.body.appendChild(holder);
        await el.updateComplete;
        await vi.waitFor(() => expect(el.querySelectorAll('[data-hyperion-rma-item]').length).toBe(2));
        expect(new URL(fetchSpy.mock.calls[0][0]).searchParams.get('order_id')).toBe('8');
    });

    test('the guest form loads the items of its order at start from the guest endpoint', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ items: ITEMS }));
        const config = { itemsAjaxUrl: 'https://shop.test/rma/guest/orderItems/', conditions: [], preloadOrderId: 9 };
        const el = await mountMarkup(createMarkup({ config, withSelect: false }));
        await vi.waitFor(() => expect(el.querySelectorAll('[data-hyperion-rma-item]').length).toBe(2));
        const url = new URL(fetchSpy.mock.calls[0][0]);
        expect(url.pathname).toBe('/rma/guest/orderItems/');
        expect(url.searchParams.get('order_id')).toBe('9');
        expect(el.querySelector('[data-hyperion-rma-file]')).toBeNull();
    });

    test('an order without returnable items says so in the status line', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ items: [] }));
        const el = await mountMarkup(createMarkup());
        await chooseOrder(el, '7');
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-rma-items-status]').textContent).toBe(LABELS.empty));
    });

    test('the error of the items reply is shown as text in the alert line and marks the order field', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ items: [], error: 'Order not found.' }));
        const el = await mountMarkup(createMarkup());
        await chooseOrder(el, '7');
        const alert = el.querySelector('[role="alert"][data-hyperion-rma-alert]');
        await vi.waitFor(() => expect(alert.textContent).toBe('Order not found.'));
        expect(el.querySelector('[data-hyperion-rma-order]').getAttribute('aria-invalid')).toBe('true');
    });

    test('a failed items request shows the load error in the alert line', async () => {
        vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
        const el = await mountMarkup(createMarkup());
        await chooseOrder(el, '7');
        const alert = el.querySelector('[role="alert"][data-hyperion-rma-alert]');
        await vi.waitFor(() => expect(alert.textContent).toBe(LABELS.loadError));
        expect(el.querySelector('[data-hyperion-rma-items-status]').textContent).toBe('');
    });

    test('a submit with items and none selected is stopped with an error', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ items: ITEMS }));
        const el = await mountMarkup(createMarkup());
        await chooseOrder(el, '7');
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-rma-item]')).not.toBeNull());
        const event = new Event('submit', { cancelable: true });
        el.querySelector('form').dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
        expect(el.querySelector('[data-hyperion-rma-alert]').textContent).toBe(LABELS.selectItem);
        await el.updateComplete;
        expect(el.querySelector('[data-hyperion-rma-item="11"] [data-hyperion-rma-item-select]').getAttribute('aria-invalid')).toBe('true');
    });

    test('a submit with a selected item goes to the server', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ items: ITEMS }));
        const el = await mountMarkup(createMarkup());
        await chooseOrder(el, '7');
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-rma-item]')).not.toBeNull());
        const checkbox = el.querySelector('[data-hyperion-rma-item="11"] [data-hyperion-rma-item-select]');
        checkbox.checked = true;
        checkbox.dispatchEvent(new Event('change', { bubbles: true }));
        await el.updateComplete;
        const event = new Event('submit', { cancelable: true });
        el.querySelector('form').dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
    });
});

describe('hyperion-rma-form -- attachments', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    test('a file of an extension that is not allowed is refused without a request', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        const el = await mountMarkup(createMarkup());
        el.addFiles([makeFile('notes.exe')]);
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(el.querySelector('[role="alert"][data-hyperion-rma-file-alert]').textContent).toBe('File type not allowed: exe');
        expect(el.querySelector('[data-hyperion-rma-file]').getAttribute('aria-invalid')).toBe('true');
    });

    test('a file over the size limit is refused without a request', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        const el = await mountMarkup(createMarkup());
        el.addFiles([makeFile('photo.jpg', 2 * 1024 * 1024)]);
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(el.querySelector('[data-hyperion-rma-file-alert]').textContent).toBe('File "photo.jpg" exceeds the maximum allowed size.');
    });

    test('files beyond the count limit are refused', async () => {
        let count = 0;
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
            count += 1;
            return jsonResponse({ success: true, file: { file: `${'a'.repeat(31)}${count}.jpg`, name: `p${count}.jpg`, size: 10, type: 'image/jpeg', tmp_path: 'rma/tmp/x' } });
        });
        const el = await mountMarkup(createMarkup());
        el.addFiles([makeFile('p1.jpg'), makeFile('p2.jpg'), makeFile('p3.jpg')]);
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        expect(el.querySelector('[data-hyperion-rma-file-alert]').textContent).toBe('Maximum number of files reached (2).');
    });

    test('the upload posts the file and the form key, and the attachments field holds the uploaded file', async () => {
        const uploaded = { file: `${'0'.repeat(32)}.pdf`, name: 'receipt.pdf', size: 10, type: 'application/pdf', tmp_path: `rma/tmp/${'0'.repeat(32)}.pdf` };
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ success: true, file: uploaded }));
        const el = await mountMarkup(createMarkup());
        const input = el.querySelector('[data-hyperion-rma-file]');
        Object.defineProperty(input, 'files', { value: [makeFile('receipt.pdf')], configurable: true });
        input.dispatchEvent(new Event('change', { bubbles: true }));

        const [url, init] = fetchSpy.mock.calls[0];
        expect(url).toBe(CUSTOMER_CONFIG.uploadUrl);
        expect(init.method).toBe('POST');
        expect(init.headers['X-Requested-With']).toBe('XMLHttpRequest');
        expect(init.body.get('form_key')).toBe('fk123');
        expect(init.body.get('attachment').name).toBe('receipt.pdf');

        await vi.waitFor(() => expect(el.querySelectorAll('[data-hyperion-rma-file-item]').length).toBe(1));
        expect(JSON.parse(el.querySelector('[data-hyperion-rma-attachments]').value)).toEqual([uploaded]);
        expect(el.querySelector('[data-hyperion-rma-attachments]').getAttribute('name')).toBe('attachments');
    });

    test('the submit is busy while an upload runs and a submit is swallowed', async () => {
        let release;
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise((done) => { release = done; }));
        const el = await mountMarkup(createMarkup());
        el.addFiles([makeFile('photo.png')]);
        await el.updateComplete;
        const submit = el.querySelector('[data-hyperion-rma-submit]');
        expect(submit.getAttribute('aria-disabled')).toBe('true');
        expect(submit.getAttribute('aria-busy')).toBe('true');
        expect(submit.disabled).toBe(false);
        expect(el.querySelector('[data-hyperion-rma-file-pending]').textContent).toBe('Uploading photo.png...');
        const event = new Event('submit', { cancelable: true });
        el.querySelector('form').dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
        release(jsonResponse({ success: false, message: 'File type not allowed.' }));
        await vi.waitFor(() => expect(submit.hasAttribute('aria-disabled')).toBe(false));
    });

    test('a refused upload shows the server message in the alert line', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ success: false, message: 'File type not allowed.' }));
        const el = await mountMarkup(createMarkup());
        el.addFiles([makeFile('photo.png')]);
        const alert = el.querySelector('[role="alert"][data-hyperion-rma-file-alert]');
        await vi.waitFor(() => expect(alert.textContent).toBe('File type not allowed.'));
        expect(JSON.parse(el.querySelector('[data-hyperion-rma-attachments]').value)).toEqual([]);
    });

    test('a failed upload request shows the upload error in the alert line', async () => {
        vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
        const el = await mountMarkup(createMarkup());
        el.addFiles([makeFile('photo.png')]);
        const alert = el.querySelector('[data-hyperion-rma-file-alert]');
        await vi.waitFor(() => expect(alert.textContent).toBe(LABELS.uploadFailed));
    });

    test('removing an uploaded file takes it out of the attachments field and keeps the focus in the field', async () => {
        const uploaded = { file: `${'1'.repeat(32)}.jpg`, name: 'photo.jpg', size: 2048, type: 'image/jpeg', tmp_path: 'rma/tmp/x' };
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ success: true, file: uploaded }));
        const el = await mountMarkup(createMarkup());
        el.addFiles([makeFile('photo.jpg')]);
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-rma-file-remove]')).not.toBeNull());
        const remove = el.querySelector('[data-hyperion-rma-file-remove]');
        expect(remove.textContent.replace(/\s+/g, ' ').trim()).toBe('Remove photo.jpg');
        expect(el.querySelector('[data-hyperion-rma-file-item]').textContent).toContain('2.0 KB');
        remove.focus();
        remove.click();
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-rma-file-item]')).toBeNull());
        expect(JSON.parse(el.querySelector('[data-hyperion-rma-attachments]').value)).toEqual([]);
        await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('[data-hyperion-rma-file]')));
    });

    test('an uploaded file and its removal are told by the polite live region of the page, a refused one by its alert line only', async () => {
        const uploaded = { file: `${'2'.repeat(32)}.jpg`, name: 'photo.jpg', size: 2048, type: 'image/jpeg', tmp_path: 'rma/tmp/x' };
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ success: true, file: uploaded }));
        const el = await mountMarkup(createMarkup());
        const polite = () => document.querySelector('#hyperion-announce-polite')?.textContent ?? '';
        el.addFiles([makeFile('photo.jpg')]);
        await vi.waitFor(() => expect(polite()).toBe('photo.jpg was uploaded.'));
        el.querySelector('[data-hyperion-rma-file-remove]').click();
        await vi.waitFor(() => expect(polite()).toBe('photo.jpg was removed.'));
        fetchSpy.mockResolvedValue(jsonResponse({ success: false, message: 'Not a picture.' }));
        el.addFiles([makeFile('other.jpg')]);
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-rma-file-alert]').textContent).toBe('Not a picture.'));
        expect(polite()).not.toContain('other.jpg');
    });
});

describe('hyperion-rma-form -- comment form', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    function commentMarkup() {
        const config = { uploadUrl: CUSTOMER_CONFIG.uploadUrl, allowedExtensions: 'jpg', maxFileSize: 1, maxFiles: 2 };
        return `<hyperion-rma-form mode="comment" config="${attr(config)}" labels="${attr(LABELS)}">
            <form action="https://shop.test/rma/customer_comment/save/" method="post">
                <input type="hidden" name="form_key" value="fk123">
                <input type="hidden" name="rma_id" value="5">
                <textarea name="comment" required data-hyperion-rma-comment>Box arrived open</textarea>
                <input type="file" multiple data-hyperion-rma-file>
                <p role="alert" data-hyperion-rma-file-alert></p>
                <ul data-hyperion-rma-files></ul>
                <input type="hidden" name="attachments" value="[]" data-hyperion-rma-attachments>
                <p role="alert" data-hyperion-rma-alert></p>
                <button type="submit" data-hyperion-rma-submit>Send</button>
            </form>
        </hyperion-rma-form>`;
    }

    test('the comment is posted with fetch and the page reloads once it is saved', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ success: true, comment: { entity_id: 3 } }));
        const el = await mountMarkup(commentMarkup());
        el.reload = vi.fn();
        const event = new Event('submit', { cancelable: true });
        el.querySelector('form').dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
        await vi.waitFor(() => expect(el.reload).toHaveBeenCalledTimes(1));
        const [url, init] = fetchSpy.mock.calls[0];
        expect(url).toBe('https://shop.test/rma/customer_comment/save/');
        expect(init.headers['X-Requested-With']).toBe('XMLHttpRequest');
        expect(init.body.get('rma_id')).toBe('5');
        expect(init.body.get('comment')).toBe('Box arrived open');
        expect(init.body.get('form_key')).toBe('fk123');
        expect(init.body.get('attachments')).toBe('[]');
    });

    test('a refused comment shows the server message in the alert line and does not reload', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ success: false, message: 'Not authorized.' }));
        const el = await mountMarkup(commentMarkup());
        el.reload = vi.fn();
        el.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
        await vi.waitFor(() => expect(el.querySelector('[role="alert"][data-hyperion-rma-alert]').textContent).toBe('Not authorized.'));
        expect(el.reload).not.toHaveBeenCalled();
    });

    test('a failed comment request shows the generic error', async () => {
        vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
        const el = await mountMarkup(commentMarkup());
        el.reload = vi.fn();
        el.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-rma-alert]').textContent).toBe(LABELS.commentFailed));
    });
});

describe('hyperion-rma-form -- source rules', () => {
    test('uses semantic color tokens only', () => {
        expect(SOURCE).not.toMatch(FORBIDDEN_PALETTE_REGEX);
        expect(SOURCE).not.toMatch(HEX_COLOR_REGEX);
    });

    test('carries no English phrase of its own: every text comes from the labels', () => {
        // Phrases of several words: a one-word phrase can also be a label key.
        for (const phrase of Object.values(LABELS).filter((text) => text.includes(' '))) {
            expect(SOURCE.includes(`'${phrase}'`)).toBe(false);
        }
    });
});
