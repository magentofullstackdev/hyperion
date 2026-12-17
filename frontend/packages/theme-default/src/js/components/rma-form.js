// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev


import { html, nothing, render as renderInto } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { announce } from '../lib/announce.js';
import { ensureFormKey, getCachedFormKey } from '../lib/form-key.js';

let instanceCount = 0;

function parseObject(text) {
    if (!text) return {};
    try {
        const parsed = JSON.parse(text);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

function format(template, ...args) {
    return String(template ?? '').replace(/%(\d+)/g, (match, index) => {
        const value = args[Number(index) - 1];
        return value === undefined ? match : String(value);
    });
}

/** Human file size, the same units as the module's own upload list. */
export function formatFileSize(bytes) {
    const size = Number(bytes) || 0;
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

/** Lower-case extension of a file name, '' when it has none. */
export function fileExtension(name) {
    const text = String(name ?? '');
    const dot = text.lastIndexOf('.');
    return dot > 0 && dot < text.length - 1 ? text.slice(dot + 1).toLowerCase() : '';
}

/**
 * The return request form and the comment form of the optional MageOS_RMA
 * module, without RequireJS, jQuery or Alpine.
 *
 * Light DOM. The element wraps a server-rendered `<form>` that posts to the
 * module's own controllers, so the page reads correctly before the chunk
 * arrives and the order select and the submit button work without a script.
 * The element only fills two empty hosts of that form (the items table and
 * the list of uploaded files) and writes the text of lines that exist from
 * the first render; it never replaces server markup.
 *
 * Modes (`mode` attribute):
 *
 *   create   (default) the request form of `rma/customer/create` and
 *            `rma/guest/create`. When the order changes (and at start when an
 *            order is already chosen) the eligible items are requested from
 *            `itemsAjaxUrl` (`GET ?order_id=`, reply `{items: [...]}` or
 *            `{items: [], error}`) and rendered as one table row per item with
 *            the fields the module's Save controllers read:
 *            `items[<order_item_id>][selected]` (checkbox, value 1),
 *            `items[<order_item_id>][qty_requested]` (number, 1 to the
 *            available quantity) and `items[<order_item_id>][condition_id]`
 *            (select of `conditions`). The quantity and the condition are
 *            disabled until the row is selected, so an unselected row posts
 *            nothing. Reason and resolution are server-rendered selects of the
 *            form (`reason_id`, `resolution_type_id`): the module stores them
 *            once per request, not per item. Submitting with an item list and
 *            no selected row is stopped with an error.
 *   comment  the comment form of `rma/customer/view`. The module's comment
 *            controller answers JSON only (`{success, message}`), so the
 *            submit is sent with `fetch` and the page reloads on success,
 *            which prints the new comment and its attachments server side.
 *
 * Attachments (both modes, when the configuration has an `uploadUrl`): a
 * plain `<input type="file" multiple>`; each chosen file is checked against
 * the allowed extensions, the size limit (MB) and the file count, then posted
 * alone to the upload controller (`attachment` plus `form_key`). Its reply
 * `{success: true, file: {file, name, size, type, tmp_path}}` names the
 * temporary file under a random name; the uploaded objects are kept, as the
 * module's own scripts do, as a JSON array in the hidden `attachments` field
 * the Save controllers read (the server only accepts the random `file` names
 * it handed out). While an upload runs the submit button is busy
 * (`aria-disabled` + `aria-busy`, still focusable) and a submit is swallowed.
 *
 * Light DOM contract, the hooks of the server markup (all optional except
 * the form):
 *   [data-hyperion-rma-order]         the order select
 *   [data-hyperion-rma-items-status]  `role="status"` line of the items area
 *   [data-hyperion-rma-items]         empty host of the items table
 *   [data-hyperion-rma-alert]         `role="alert"` line of the form
 *   [data-hyperion-rma-file]          the file input
 *   [data-hyperion-rma-file-alert]    `role="alert"` line of the file input
 *   [data-hyperion-rma-files]         empty `<ul>` host of the uploaded files
 *   [data-hyperion-rma-attachments]   hidden `attachments` field
 *   [data-hyperion-rma-submit]        the submit button
 *
 * Markup the element renders: rows `[data-hyperion-rma-item="<id>"]` with
 * `[data-hyperion-rma-item-select]`, `[data-hyperion-rma-item-qty]`,
 * `[data-hyperion-rma-item-condition]`, `[data-hyperion-rma-item-reason]`
 * (why a row cannot be returned); uploaded files
 * `[data-hyperion-rma-file-item]` with `[data-hyperion-rma-file-remove]`,
 * uploads in progress `[data-hyperion-rma-file-pending]`.
 *
 * @summary Return request and return comment form of the RMA module.
 *
 * @attr mode - `create` (default) or `comment`.
 * @attr config - JSON: `itemsAjaxUrl`, `conditions` (`[{ value, label }]`), `preloadOrderId`, `uploadUrl`, `allowedExtensions` (comma list), `maxFileSize` (MB), `maxFiles` (the block's `getConfigJson()` on the create pages; the comment template builds the same keys).
 * @attr labels - JSON of translated phrases: `selectOrder`, `loading`, `empty`, `loadError`, `items`, `select`, `product`, `sku`, `quantity`, `condition`, `conditionPlaceholder`, `max`, `selectItem`, `typeNotAllowed` (`%1` the extension), `tooLarge` (`%1` the file name), `maxFiles` (`%1` the count), `uploading` (`%1` the file name), `uploadFailed`, `remove`, `uploaded` and `removed` (`%1` the file name, announced), `loaded` (the status line once the items are listed), `commentFailed`.
 *
 * @example
 * <hyperion-rma-form mode="create" config='{"itemsAjaxUrl":"/rma/customer/items/","conditions":[{"value":"1","label":"Opened"}]}'
 *                    labels='{"selectItem":"Select at least one item to return."}'>
 *     <form method="post" action="/rma/customer/save/">
 *         <select name="order_id" data-hyperion-rma-order>...</select>
 *         <p role="status" data-hyperion-rma-items-status></p>
 *         <div data-hyperion-rma-items></div>
 *         <p role="alert" data-hyperion-rma-alert></p>
 *         <button type="submit" data-hyperion-rma-submit>Submit Return</button>
 *     </form>
 * </hyperion-rma-form>
 */
export class HyperionRmaForm extends HyperionLightElement {
    static properties = {
        mode: { type: String },
        config: { type: String },
        labels: { type: String },
        _items: { state: true },
        _selected: { state: true },
        _selectionError: { state: true },
        _files: { state: true },
        _pending: { state: true },
        _sending: { state: true },
    };

    constructor() {
        super();
        this.mode = 'create';
        this.config = '';
        this.labels = '';
        /** @type {Array<Record<string, any>> | null} */
        this._items = null;
        this._selected = new Set();
        this._selectionError = false;
        /** @type {Array<Record<string, any>>} */
        this._files = [];
        /** @type {Array<{key: number, name: string}>} */
        this._pending = [];
        this._sending = false;
        this._generation = 0;
        this._uploadSeq = 0;
        this._wired = false;
        this._uid = `hyperion-rma-${++instanceCount}`;
        this._onOrderChange = this._onOrderChange.bind(this);
        this._onFileChange = this._onFileChange.bind(this);
        this._onSubmit = this._onSubmit.bind(this);
    }

    render() {
        return nothing;
    }

    // --- Wiring -------------------------------------------------------------

    connectedCallback() {
        super.connectedCallback();
        this._wire();
    }

    firstUpdated(changed) {
        super.firstUpdated(changed);
        // The element can be connected before the parser has added its
        // children: the first update runs after them.
        this._wire();
    }

    _wire() {
        if (this._wired) return;
        this._form = this.querySelector('form');
        if (!this._form) return;
        this._wired = true;
        this._order = this.querySelector('[data-hyperion-rma-order]');
        this._fileInput = this.querySelector('[data-hyperion-rma-file]');
        this._form.addEventListener('submit', this._onSubmit);
        this._order?.addEventListener('change', this._onOrderChange);
        this._fileInput?.addEventListener('change', this._onFileChange);
        if (this.mode !== 'comment') {
            const chosen = this._order ? this._order.value : String(this._config.preloadOrderId ?? '');
            if (chosen) this.loadItems(chosen);
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        if (!this._wired) return;
        this._wired = false;
        this._form?.removeEventListener('submit', this._onSubmit);
        this._order?.removeEventListener('change', this._onOrderChange);
        this._fileInput?.removeEventListener('change', this._onFileChange);
    }

    get _config() {
        return parseObject(this.config);
    }

    get _labels() {
        return parseObject(this.labels);
    }

    _label(key) {
        const value = this._labels[key];
        return typeof value === 'string' ? value : '';
    }

    _part(name) {
        return this.querySelector(`[data-hyperion-rma-${name}]`);
    }

    // --- Lines that exist from the first render ------------------------------

    /**
     * Write the text of a status or alert line. The line is never created or
     * replaced; the same sentence twice is emptied first and written again on
     * the next frame, so a screen reader reads it again.
     */
    _say(line, text) {
        if (!line) return;
        const value = String(text ?? '');
        if (value !== '' && line.textContent === value) {
            line.textContent = '';
            requestAnimationFrame(() => { line.textContent = value; });
            return;
        }
        line.textContent = value;
    }

    _setStatus(text) {
        this._say(this._part('items-status'), text);
    }

    _setAlert(text) {
        this._say(this._part('alert'), text);
    }

    _setFileAlert(text) {
        this._say(this._part('file-alert'), text);
        if (this._fileInput) {
            if (text) this._fileInput.setAttribute('aria-invalid', 'true');
            else this._fileInput.removeAttribute('aria-invalid');
        }
    }

    // --- Items -------------------------------------------------------------

    _onOrderChange() {
        this.loadItems(this._order ? this._order.value : '');
    }

    /** Request the items of an order; a reply that a later request superseded is dropped. */
    async loadItems(orderId) {
        const generation = ++this._generation;
        this._setAlert('');
        this._selectionError = false;
        this._order?.removeAttribute('aria-invalid');
        this._selected = new Set();
        this._items = null;
        if (!orderId) {
            this._setStatus(this._label('selectOrder'));
            return;
        }
        this._setStatus(this._label('loading'));
        let data;
        try {
            const url = new URL(String(this._config.itemsAjaxUrl ?? ''), window.location.href);
            url.searchParams.set('order_id', String(orderId));
            const response = await fetch(url.toString(), {
                headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
                credentials: 'same-origin',
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            data = await response.json();
        } catch {
            if (generation !== this._generation) return;
            this._failLoad(this._label('loadError'));
            return;
        }
        if (generation !== this._generation) return;
        if (!data || typeof data !== 'object') {
            this._failLoad(this._label('loadError'));
            return;
        }
        if (data.error) {
            this._failLoad(String(data.error));
            return;
        }
        const items = Array.isArray(data.items) ? data.items : [];
        this._items = items;
        this._setStatus(this._label(items.length ? 'loaded' : 'empty'));
    }

    _failLoad(message) {
        this._items = null;
        this._setStatus('');
        this._order?.setAttribute('aria-invalid', 'true');
        this._setAlert(message);
    }

    _toggleItem(id, checked) {
        const next = new Set(this._selected);
        if (checked) next.add(id);
        else next.delete(id);
        this._selected = next;
        if (checked && this._selectionError) {
            this._selectionError = false;
            this._setAlert('');
        }
    }

    _itemsTemplate() {
        const items = this._items;
        if (!items || !items.length) return nothing;
        const uid = this._uid;
        const conditions = Array.isArray(this._config.conditions) ? this._config.conditions : [];
        const alertId = this._part('alert')?.id || '';
        const fieldClass = 'border border-field rounded-lg bg-surface text-sm text-secondary'
            + ' focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary'
            + ' disabled:opacity-60 disabled:cursor-not-allowed';
        return html`<div class="overflow-x-auto" role="region" tabindex="0"
                aria-labelledby="${uid}-caption">
            <table class="hyperion-order-table" data-hyperion-rma-items-table>
                <caption id="${uid}-caption" class="pb-2 text-start text-sm font-medium text-secondary">${this._label('items')}</caption>
                <thead>
                    <tr>
                        <th scope="col" id="${uid}-col-select">${this._label('select')}</th>
                        <th scope="col">${this._label('product')}</th>
                        <th scope="col">${this._label('sku')}</th>
                        <th scope="col" id="${uid}-col-qty">${this._label('quantity')}</th>
                        <th scope="col" id="${uid}-col-condition">${this._label('condition')}</th>
                    </tr>
                </thead>
                <tbody>${items.map((item) => {
                    const id = String(item.order_item_id ?? '');
                    const base = `${uid}-item-${id}`;
                    const eligible = Boolean(item.is_eligible);
                    const selected = eligible && this._selected.has(id);
                    const max = Math.max(0, Number(item.qty_available) || 0);
                    const invalid = this._selectionError && eligible;
                    return html`<tr data-hyperion-rma-item=${id}>
                        <td>
                            <input type="checkbox"
                                   id="${base}-select"
                                   name="items[${id}][selected]"
                                   value="1"
                                   class="h-5 w-5 rounded border-field text-primary focus:ring-2 focus:ring-primary disabled:cursor-not-allowed"
                                   data-hyperion-rma-item-select
                                   aria-labelledby="${uid}-col-select ${base}-name"
                                   aria-describedby=${eligible ? (alertId || nothing) : `${base}-reason`}
                                   aria-invalid=${invalid ? 'true' : nothing}
                                   ?disabled=${!eligible}
                                   .checked=${selected}
                                   @change=${(event) => this._toggleItem(id, event.target.checked)}>
                        </td>
                        <td>
                            <span id="${base}-name" class="font-medium${eligible ? '' : ' text-muted'}">${item.name ?? ''}</span>
                            ${eligible ? nothing : html`<p id="${base}-reason" class="mt-1 text-xs text-secondary"
                                data-hyperion-rma-item-reason>${item.disabled_reason ?? ''}</p>`}
                        </td>
                        <td class="font-mono text-xs">${item.sku ?? ''}</td>
                        <td class="whitespace-nowrap">
                            <input type="number"
                                   name="items[${id}][qty_requested]"
                                   min="1"
                                   max=${max}
                                   value=${max}
                                   inputmode="numeric"
                                   class="w-20 px-2 py-1.5 ${fieldClass}"
                                   data-hyperion-rma-item-qty
                                   aria-labelledby="${uid}-col-qty ${base}-name"
                                   aria-describedby="${base}-max"
                                   ?disabled=${!selected}>
                            <span id="${base}-max" class="ms-1 text-xs text-muted">(${this._label('max')}: ${max})</span>
                        </td>
                        <td>
                            <select name="items[${id}][condition_id]"
                                    class="w-full min-w-[9rem] px-2 py-1.5 ${fieldClass}"
                                    data-hyperion-rma-item-condition
                                    aria-labelledby="${uid}-col-condition ${base}-name"
                                    ?disabled=${!selected}>
                                <option value="">${this._label('conditionPlaceholder')}</option>
                                ${conditions.map((condition) => html`<option value=${String(condition.value ?? '')}>${condition.label ?? ''}</option>`)}
                            </select>
                        </td>
                    </tr>`;
                })}</tbody>
            </table>
        </div>`;
    }

    // --- Attachments ---------------------------------------------------------

    _formKey() {
        const input = this._form?.querySelector('input[name="form_key"]');
        return (input && input.value) || getCachedFormKey() || ensureFormKey();
    }

    _onFileChange() {
        const input = this._fileInput;
        if (!input) return;
        const files = Array.from(input.files || []);
        input.value = '';
        this.addFiles(files);
    }

    /** Validate and upload files; the first refused file stops the batch with its message. */
    addFiles(files) {
        const config = this._config;
        if (!config.uploadUrl) return;
        const allowed = String(config.allowedExtensions ?? '')
            .split(',')
            .map((extension) => extension.trim().toLowerCase())
            .filter(Boolean);
        const maxBytes = Math.max(1, Number(config.maxFileSize) || 10) * 1024 * 1024;
        const maxFiles = Math.max(1, Number(config.maxFiles) || 5);
        this._setFileAlert('');
        for (const file of files) {
            if (this._files.length + this._pending.length >= maxFiles) {
                this._setFileAlert(format(this._label('maxFiles'), maxFiles));
                return;
            }
            const extension = fileExtension(file.name);
            if (allowed.length && !allowed.includes(extension)) {
                this._setFileAlert(format(this._label('typeNotAllowed'), extension));
                return;
            }
            if (file.size > maxBytes) {
                this._setFileAlert(format(this._label('tooLarge'), file.name));
                return;
            }
            this._upload(file);
        }
    }

    async _upload(file) {
        const key = ++this._uploadSeq;
        this._pending = [...this._pending, { key, name: file.name }];
        const body = new FormData();
        body.append('attachment', file);
        body.append('form_key', this._formKey());
        try {
            const response = await fetch(String(this._config.uploadUrl), {
                method: 'POST',
                body,
                headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
                credentials: 'same-origin',
            });
            const data = await response.json();
            if (data && data.success && data.file && typeof data.file.file === 'string') {
                this._files = [...this._files, data.file];
                this._announceFile('uploaded', data.file.name ?? file.name);
            } else {
                this._setFileAlert(data && data.message ? String(data.message) : this._label('uploadFailed'));
            }
        } catch {
            this._setFileAlert(this._label('uploadFailed'));
        } finally {
            this._pending = this._pending.filter((entry) => entry.key !== key);
        }
    }

    /** The list of files is no live region: what happened to one is told by the page's polite one. */
    _announceFile(label, name) {
        const text = this._label(label);
        if (text) announce(format(text, name));
    }

    async _removeFile(index) {
        const removed = this._files[index];
        this._files = this._files.filter((_file, position) => position !== index);
        this._setFileAlert('');
        await this.updateComplete;
        // The removed button had the focus: move it to the file now at that
        // place, the previous one, or the file input.
        const buttons = this.querySelectorAll('[data-hyperion-rma-file-remove]');
        const target = buttons[index] || buttons[index - 1] || this._fileInput;
        if (target instanceof HTMLElement) target.focus();
        if (removed) this._announceFile('removed', removed.name ?? '');
    }

    _filesTemplate() {
        return html`${this._pending.map((entry) => html`<li class="mt-2 px-3 py-2 rounded-lg border border-subtle text-sm text-muted"
                data-hyperion-rma-file-pending>${format(this._label('uploading'), entry.name)}</li>`)}${this._files.map((file, index) => html`<li class="mt-2 flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-subtle text-sm"
                data-hyperion-rma-file-item>
                <span class="min-w-0 truncate text-secondary">${file.name ?? ''} <span class="text-xs text-muted">(${formatFileSize(file.size)})</span></span>
                <button type="button"
                        class="shrink-0 inline-flex items-center min-h-[2rem] px-2 rounded text-sm font-medium text-error-strong hover:underline
                               focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        data-hyperion-rma-file-remove
                        @click=${() => this._removeFile(index)}>${this._label('remove')} <span class="sr-only">${file.name ?? ''}</span></button>
            </li>`)}`;
    }

    // --- Submit ------------------------------------------------------------

    get _busy() {
        return this._pending.length > 0 || this._sending;
    }

    _onSubmit(event) {
        if (this._busy) {
            event.preventDefault();
            return;
        }
        if (this.mode === 'comment') {
            event.preventDefault();
            this._sendComment();
            return;
        }
        const items = this._items;
        if (items && !items.some((item) => item.is_eligible && this._selected.has(String(item.order_item_id)))) {
            event.preventDefault();
            this._selectionError = true;
            this._setAlert(this._label('selectItem'));
            const first = /** @type {HTMLInputElement | null} */ (this.querySelector('[data-hyperion-rma-item-select]:not([disabled])'));
            first?.focus();
        }
    }

    async _sendComment() {
        const form = this._form;
        if (!form) return;
        this._sending = true;
        this._setAlert('');
        let data;
        try {
            const response = await fetch(form.action, {
                method: 'POST',
                body: new FormData(form),
                headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
                credentials: 'same-origin',
            });
            data = await response.json();
        } catch {
            data = null;
        }
        this._sending = false;
        if (data && data.success) {
            if (data.attachment_error) {
                // The comment is saved; only its files were refused. The text
                // stays on screen until the next visit prints the comment.
                const comment = form.querySelector('textarea[name="comment"]');
                if (comment instanceof HTMLTextAreaElement) comment.value = '';
                this._files = [];
                this._setFileAlert(String(data.attachment_error));
                return;
            }
            this.reload();
            return;
        }
        this._setAlert(data && data.message ? String(data.message) : this._label('commentFailed'));
    }

    /** Full page reload after a saved comment (a seam for the tests). */
    reload() {
        window.location.reload();
    }

    // --- Render into the server hosts --------------------------------------

    updated(changed) {
        super.updated(changed);
        const itemsHost = this._part('items');
        if (itemsHost && (changed.has('_items') || changed.has('_selected') || changed.has('_selectionError'))) {
            renderInto(this._itemsTemplate(), itemsHost);
        }
        const filesHost = this._part('files');
        if (filesHost && (changed.has('_files') || changed.has('_pending'))) {
            renderInto(this._filesTemplate(), filesHost);
        }
        if (changed.has('_files')) {
            const field = this._part('attachments');
            if (field instanceof HTMLInputElement) field.value = JSON.stringify(this._files);
        }
        const submit = this._part('submit');
        if (submit) {
            if (this._busy) {
                submit.setAttribute('aria-disabled', 'true');
                submit.setAttribute('aria-busy', 'true');
            } else {
                submit.removeAttribute('aria-disabled');
                submit.removeAttribute('aria-busy');
            }
        }
    }
}
