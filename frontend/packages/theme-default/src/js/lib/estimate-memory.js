// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The shipping estimator of the cart page: the keyboard focus after its
// swaps and the last destination the shopper estimated.
//
// Focus. An estimate replaces `#hyperion-cart-items`, the estimator with it.
// htmx puts the focus back on an element of the same `id` by itself (the
// postcode field); a rate radio or the Estimate button has none, so the
// focus would fall to the body and the next Tab would leave the cart. The
// control to give the focus back to is the one that has it inside the
// estimator form when the swap begins (`htmx:beforeSwap`); with the focus
// nowhere at that moment, the control that had it, or triggered the
// request, when the request left. A focus anywhere else when the swap
// begins (the coupon field the shopper moved to meanwhile, the estimator's
// own summary that htmx gives back by id) is not the estimator's to move.
// The control with the same `id`, else the same `name` and `value`, of the
// new form takes the focus, without scrolling, at the settle of the swap
// (until then htmx keeps the old element's `class` on a new one with the
// same id). Nothing moves while the focus is somewhere (htmx gave it back by
// id, nothing was swapped, or the shopper moved on).
//
// Busy state. While an estimate runs, the rates slot (the form's
// `hx-indicator`, printed in every state) carries `htmx-request` and is
// dimmed, and the rate group carries `aria-busy="true"`. The radios stay
// enabled and keep the focus: a newer choice replaces the request in flight
// (`hx-sync="this:replace"` on the form).
//
// What the shopper typed while an answer was on its way. Every answer that
// replaces the section prints the destination the server knew: a postcode
// typed while the answer of the country was on its way, or while a quantity
// was updated, would be gone. The fields that differ from what the last
// estimate sent (or, without one, from what the page printed) go into the
// new form, the panel stays open, the caret where it was. A change that was
// already made is sent again (htmx drops the delayed request of a form that
// left the document); a field still being typed in is sent when it is left.
//
// Destination. After an estimate whose answer offers rates
// (`data-hyperion-estimate-outcome="rates"` on the new section) the country,
// region and postcode are stored in localStorage under
// `hyperion_estimate_dest:<data-hyperion-estimate-key>` (one entry per store
// view). A section with an empty or missing key has no memory: nothing is
// read, stored or removed for it. A cart page whose estimator holds no
// destination and that the shopper has not edited gets those fields back
// WITHOUT posting: no request leaves, the shopper presses Estimate or edits
// a field. "No destination" is the server's own test on what it printed:
// outcome `none`, neither a region (the `region-id` and `region` attributes
// of the region control) nor a postcode (the field's `value` attribute), and
// no request for the rates of a printed address in the rates slot (an
// `hx-get` with `prefill=1`). Emptying the region and the postcode removes
// the entry; the sign-out page removes every entry (lib/checkout-drafts.js,
// which holds the same prefix). Nothing but the destination is stored; a
// storage the browser refuses is ignored.
//
// Delegated listeners on the document, added once: the estimator comes and
// goes with the swaps of the cart. The shipping policy dialog of the
// estimator gets its fallback for browsers without Invoker Commands from the
// same install (lib/shipping-policy.js).

import { restoreLostFocus } from './focus-trap.js';
import { installShippingPolicy } from './shipping-policy.js';

const SECTION = '[data-hyperion-cart-estimate]';
const FORM = '[data-hyperion-cart-estimate-form]';
const RATES = '[data-hyperion-cart-estimate-rates]';
const RATES_SLOT = '[data-hyperion-cart-estimate-rates-slot]';
const KEY_ATTRIBUTE = 'data-hyperion-estimate-key';
const OUTCOME_ATTRIBUTE = 'data-hyperion-estimate-outcome';
const REGION_SELECT = 'hyperion-region-select';
const STORAGE_PREFIX = 'hyperion_estimate_dest:';
const FIELDS = ['country_id', 'region_id', 'region', 'postcode'];

// The `change` event of a prefilled country (the region list follows it)
// carries this mark; its request is canceled at `htmx:confirm`.
const PREFILL = Symbol('hyperion-estimate-prefill');

const installed = new WeakSet();

const storageOf = (doc) => {
    try {
        return doc.defaultView?.localStorage ?? null;
    } catch {
        return null;
    }
};

const storageKey = (section) => {
    const key = section?.getAttribute(KEY_ATTRIBUTE) ?? '';
    return key === '' ? null : STORAGE_PREFIX + key;
};

/** The named control of a form ('' name means inactive: the region control the country does not use). */
const field = (form, name) => form?.querySelector(`[name="${name}"]`) ?? null;

/**
 * The destination of an estimator form.
 *
 * @param {HTMLFormElement} form
 * @returns {{country_id: string, region_id: string, region: string, postcode: string}}
 */
export function readDestination(form) {
    const destination = {};
    for (const name of FIELDS) destination[name] = String(field(form, name)?.value ?? '').trim();
    return destination;
}

function load(doc, key) {
    try {
        const raw = storageOf(doc)?.getItem(key);
        const value = raw ? JSON.parse(raw) : null;
        if (!value || typeof value !== 'object' || typeof value.country_id !== 'string' || value.country_id === '') return null;
        return Object.fromEntries(FIELDS.map((name) => [name, typeof value[name] === 'string' ? value[name] : '']));
    } catch {
        return null;
    }
}

function save(doc, key, destination) {
    try {
        storageOf(doc)?.setItem(key, JSON.stringify(destination));
    } catch {
        // A full or refused storage only loses the convenience.
    }
}

function forget(doc, key) {
    try {
        storageOf(doc)?.removeItem(key);
    } catch {
        // As above.
    }
}

// A field the shopper changed against what the page printed. A select is
// changed when its selection differs from the option printed `selected` (the
// first option when none is).
const edited = (control) => {
    if (control.tagName === 'SELECT') {
        const options = [...control.options];
        const marked = options.map((option) => option.hasAttribute('selected')).lastIndexOf(true);
        const printed = marked === -1 ? 0 : marked;
        return options.some((option, index) => option.selected !== (index === printed));
    }
    return /^(checkbox|radio)$/.test(control.type) ? control.checked !== control.defaultChecked : control.value !== control.defaultValue;
};

/**
 * Whether the server printed a destination into the estimator: a region or
 * a postcode in the values it rendered (the test of
 * `EstimateDestination::isSet()`), or the request that loads the rates of a
 * printed address when the panel opens.
 *
 * @param {HTMLFormElement} form
 * @param {Element} postcode
 */
function printedDestination(form, postcode) {
    const regions = form.querySelector(REGION_SELECT);
    const printed = [regions?.getAttribute('region-id'), regions?.getAttribute('region'), postcode.getAttribute('value')];
    if (printed.some((value) => (value ?? '') !== '')) return true;
    const lazy = form.querySelector(RATES_SLOT)?.getAttribute('hx-get');
    if (!lazy) return false;
    try {
        return new URL(lazy, form.ownerDocument.baseURI).searchParams.get('prefill') === '1';
    } catch {
        // An address the page cannot parse: count it as printed, the stored
        // destination then stays out.
        return true;
    }
}

/**
 * Put a remembered destination into an estimator that holds none. Returns
 * whether the fields were filled.
 *
 * @param {Element} section
 */
function prefill(section) {
    const doc = section.ownerDocument;
    const key = storageKey(section);
    const form = section.querySelector(FORM);
    if (!key || !form || section.getAttribute(OUTCOME_ATTRIBUTE) !== 'none') return false;
    const postcode = field(form, 'postcode');
    const country = field(form, 'country_id');
    if (!postcode || !country || postcode.value.trim() !== '' || printedDestination(form, postcode)) return false;
    if ([...form.querySelectorAll('input, select, textarea')].some((control) => control.type !== 'hidden' && edited(control))) return false;
    const destination = load(doc, key);
    if (!destination || ![...country.options].some((option) => option.value === destination.country_id)) return false;

    // The region control restores these when it builds the list of the country.
    const regions = form.querySelector(REGION_SELECT);
    regions?.setAttribute('region-id', destination.region_id);
    regions?.setAttribute('region', destination.region);
    if (country.value !== destination.country_id) {
        country.value = destination.country_id;
        const change = new Event('change', { bubbles: true });
        change[PREFILL] = true;
        country.dispatchEvent(change);
    }
    const regionId = field(form, 'region_id');
    if (regionId && [...(regionId.options ?? [])].some((option) => option.value === destination.region_id)) {
        regionId.value = destination.region_id;
    }
    const region = field(form, 'region');
    if (region) region.value = destination.region;
    postcode.value = destination.postcode;
    return true;
}

/**
 * The control of a new form that stands for one of the old form: same `id`,
 * else same `name` and `value` (a rate radio), else same `name`, else the
 * same kind of button.
 */
function counterpart(form, remembered) {
    const { id, name, value, tag, type } = remembered;
    if (id) {
        const byId = form.ownerDocument.getElementById(id);
        if (byId && form.contains(byId)) return byId;
    }
    const controls = [...form.querySelectorAll('input, select, textarea, button')];
    if (name) {
        const same = controls.filter((control) => control.getAttribute('name') === name);
        return same.find((control) => control.value === value) ?? same.find((control) => control.checked) ?? same[0] ?? null;
    }
    return controls.find((control) => control.tagName === tag && control.type === type) ?? null;
}

/**
 * What the new estimator takes over from the one a swap replaces: the
 * fields that differ from the destination this answer was asked for
 * (`sent`), or, for the answer of another request, from the printed ones.
 */
function carryOver(section, sent) {
    const form = section.querySelector(FORM);
    if (!form) return null;
    const values = readDestination(form);
    const names = FIELDS.filter((name) => {
        const control = field(form, name);
        return control && (sent ? values[name] !== sent[name] : edited(control));
    });
    const typing = names.map((name) => field(form, name)).find((control) => control === form.ownerDocument.activeElement) ?? null;
    return {
        open: section.open === true,
        values: Object.fromEntries(names.map((name) => [name, values[name]])),
        typing: typing?.id ?? null,
        caret: typing && typeof typing.selectionStart === 'number' ? [typing.selectionStart, typing.selectionEnd] : null,
    };
}

/** Put the taken over fields into the new estimator. */
function takeOver(section, { open, values, typing, caret }) {
    const doc = section.ownerDocument;
    const form = section.querySelector(FORM);
    if (open) section.open = true;
    if (!form) return;
    if (values.region_id !== undefined || values.region !== undefined) {
        // The region control restores these when it builds the list of the country.
        const regions = form.querySelector(REGION_SELECT);
        regions?.setAttribute('region-id', values.region_id ?? '');
        regions?.setAttribute('region', values.region ?? '');
    }
    const country = field(form, 'country_id');
    if (values.country_id !== undefined && country && country.value !== values.country_id) {
        country.value = values.country_id;
        const change = new Event('change', { bubbles: true });
        change[PREFILL] = true;
        country.dispatchEvent(change);
    }
    for (const name of ['region_id', 'region', 'postcode']) {
        const control = field(form, name);
        if (control && values[name] !== undefined) control.value = values[name];
    }
    const typed = typing ? doc.getElementById(typing) : null;
    if (caret && typed && typed === doc.activeElement) typed.setSelectionRange(...caret);
}

const describeControl = (control) => ({
    id: control.id || '',
    name: control.getAttribute('name') || '',
    value: control.value ?? '',
    tag: control.tagName,
    type: control.type ?? '',
});

/**
 * Install the focus restore, the destination memory and the shipping policy
 * fallback on a document. The listeners are added once per document; every
 * call puts a remembered destination into the estimator on the page when it
 * holds none.
 *
 * @param {Document} doc
 */
export function installEstimateMemory(doc = document) {
    installShippingPolicy(doc);
    const current = doc.querySelector(SECTION);
    if (current) prefill(current);
    if (installed.has(doc)) return;
    installed.add(doc);

    // The estimate in flight: its request, the control to give the focus back
    // to, the destination it asked for.
    let pending = null;
    // The form whose destination the shopper changed since its last estimate left.
    let touched = null;
    // The fields the next section takes over, with the request of its answer.
    let carried = null;
    // The estimate swapped in, waiting for its settle to move the focus.
    let settling = null;
    // The rate group marked busy, with the request it waits for.
    let busy = null;

    const endBusy = () => {
        busy?.group.removeAttribute('aria-busy');
        busy = null;
    };

    doc.addEventListener('htmx:confirm', (event) => {
        if (event.detail?.triggeringEvent?.[PREFILL]) event.preventDefault();
    });

    doc.addEventListener('htmx:beforeRequest', (event) => {
        const detail = event.detail ?? {};
        const form = detail.elt?.closest?.(FORM);
        // A request of another element (a quantity step, a coupon, the header
        // state) leaves the estimate in flight alone: its answer is matched
        // by its own request below, and a swap that is not the estimate's
        // goes through the branch for other swaps.
        if (!form) return;
        // The focused control of the form; with the focus nowhere (a click
        // that does not focus), the control that triggered the request. A
        // focus outside the form is not the estimator's to move.
        const active = doc.activeElement;
        const trigger = detail.requestConfig?.triggeringEvent?.target;
        let origin = null;
        if (active && active !== doc.body) {
            if (form.contains(active)) origin = active;
        } else if (trigger instanceof Element && form.contains(trigger)) {
            origin = trigger;
        }
        pending = { xhr: detail.xhr, control: origin ? describeControl(origin) : null, sent: readDestination(form) };
        touched = null;
        // The events of a form that left the document end at the form.
        form.addEventListener('htmx:afterRequest', (ending) => {
            if (!form.isConnected) onEnd(ending);
        }, { once: true });

        endBusy();
        const group = form.querySelector(RATES);
        if (group) {
            group.setAttribute('aria-busy', 'true');
            busy = { xhr: detail.xhr, group };
        }
    });

    const onEnd = (event) => {
        const xhr = event.detail?.xhr;
        if (busy && xhr === busy.xhr) endBusy();
        // An aborted or lost request carries no `successful` at all.
        if (pending && xhr === pending.xhr && event.detail?.successful !== true) pending = null;
    };
    doc.addEventListener('htmx:afterRequest', onEnd);

    // Any answer that replaces the section around the estimator.
    doc.addEventListener('htmx:beforeSwap', (event) => {
        const section = doc.querySelector(SECTION);
        const target = event.detail?.target;
        if (!section || typeof target?.contains !== 'function' || !target.contains(section)) return;
        const own = !!pending && pending.xhr === event.detail.xhr;
        const changed = !!touched && section.contains(touched);
        // Nothing changed and nothing under way: the new form is the server's.
        const taken = changed || (pending && !own) ? carryOver(section, own ? pending.sent : null) : null;
        carried = taken && { ...taken, xhr: event.detail.xhr, send: changed };
    });

    // The swap of the estimate begins: what has the focus now decides. A
    // control of the estimator form is the one to find again; with the focus
    // lost, the control noted when the request left; anything else stays
    // where it is.
    doc.addEventListener('htmx:beforeSwap', (event) => {
        if (!pending || event.detail?.xhr !== pending.xhr) return;
        const form = event.detail.requestConfig?.elt?.closest?.(FORM);
        const active = doc.activeElement;
        if (active && active !== doc.body && active.isConnected) {
            pending.control = form?.contains(active) ? describeControl(active) : null;
        }
    });

    doc.addEventListener('htmx:afterSwap', (event) => {
        const detail = event.detail ?? {};
        const swapped = doc.querySelector(SECTION);
        const taken = carried && carried.xhr === detail.xhr && swapped && event.target?.contains?.(swapped);
        if (!pending || detail.xhr !== pending.xhr) {
            // A swap of the cart that was no estimate (a quantity update) may
            // bring a new, empty estimator.
            if (taken) takeOver(swapped, carried);
            if (swapped) prefill(swapped);
            return;
        }
        const { control } = pending;
        pending = null;
        const section = doc.querySelector(SECTION);
        const form = section?.querySelector(FORM);
        if (!section || !form) return;

        const key = storageKey(section);
        if (key && section.getAttribute(OUTCOME_ATTRIBUTE) === 'rates') {
            const destination = readDestination(form);
            if (destination.country_id !== '') save(doc, key, destination);
        }
        // After the save: only a destination that has rates is remembered.
        if (taken) takeOver(section, carried);

        settling = control ? { xhr: detail.xhr, control } : null;
    });

    // The settle: htmx reads the new form now. A change it dropped with the
    // old one is sent; a field the shopper is still in waits until it is left
    // (a browser fires no `change` for a value that was put there).
    doc.addEventListener('htmx:afterSettle', (event) => {
        const form = doc.querySelector(SECTION)?.querySelector(FORM);
        if (!carried || event.detail?.xhr !== carried.xhr || !form || !event.target?.contains?.(form)) return;
        const { send, values, typing } = carried;
        carried = null;
        if (send) touched = form;
        // The free text region sends nothing by itself, here neither.
        if (!send || !['country_id', 'region_id', 'postcode'].some((name) => name in values)) return;
        const submit = () => {
            if (touched === form && form.isConnected) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        };
        const typed = typing ? doc.getElementById(typing) : null;
        if (typed && typed === doc.activeElement) typed.addEventListener('blur', submit, { once: true });
        else submit();
    });

    // Capture: a rate choice leaves before the event gets to the document.
    const onTouch = (event) => {
        const form = event[PREFILL] ? null : event.target?.closest?.(FORM);
        if (form) touched = form;
    };
    doc.addEventListener('input', onTouch, true);
    doc.addEventListener('change', onTouch, true);

    // Every element the answer swapped in settles with the same details: the
    // first one moves the focus, into the estimator in the page by then.
    doc.addEventListener('htmx:afterSettle', (event) => {
        if (!settling || event.detail?.xhr !== settling.xhr) return;
        const { control } = settling;
        settling = null;
        const form = doc.querySelector(SECTION)?.querySelector(FORM);
        if (form) restoreLostFocus([() => counterpart(form, control)]);
    });

    // The shopper empties the destination: the entry goes.
    const onEdit = (event) => {
        if (event[PREFILL]) return;
        const form = event.target?.closest?.(FORM);
        const section = form?.closest(SECTION);
        const key = storageKey(section);
        if (!key) return;
        const { region_id: regionId, region, postcode } = readDestination(form);
        if (regionId === '' && region === '' && postcode === '') forget(doc, key);
    };
    doc.addEventListener('input', onEdit);
    doc.addEventListener('change', onEdit);
}
