// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Where the shipping extension chunk (`shipping-extension-host.ts`) plugs
 * its drawing into the checkout once it arrived: the address step of
 * `<checkout-shipping>`, the host under the rates and the summary lines
 * under the shipping row of `<summary-totals>`, whether the shipping
 * save of a rate is held (read by the flow actions) and the validation of
 * the active elements on an order attempt (the order pipeline). Null on a store
 * without shipping extensions, where nothing else of the chunk is in the
 * page, and until the chunk arrived. Next to it, the placeholders of the
 * server skeleton that stand in for the extension elements until they are
 * mounted, and the one template of a summary line, which the first frame
 * draws from the configuration before the chunk arrived.
 */
import { html, type TemplateResult } from 'lit';
import { Signal } from 'signal-polyfill';

import type { ShippingExtensionConfig } from '../../extension-api.js';

import { peekCheckoutConfig } from '../bootstrap-config.js';
import { shippingExtensionsValid } from '../extension/gates.js';
import { matchesShippingMethod } from '../extension/match-shipping.js';
import { plainMessage } from '../extension/public-error.js';
import { watchValue } from '../extension/watch.js';
import { getStore } from '../store/index.js';
import { t } from '../utils/i18n.js';

export interface ShippingExtensionView {
    /** The address step around the editor. */
    address(editor: unknown): unknown;
    /** What goes under the rate list. */
    afterMethods(): unknown;
    /** The summary lines of the active extensions, under the shipping total. */
    summary(): unknown;
    /** A required extension of `selected` is not complete: its shipping save is held. Synchronous. */
    holdsSave(selected: { readonly carrier_code: string; readonly method_code: string } | null): boolean;
    /**
     * `validate()` of the active elements of the selected rate, for an order
     * attempt: false when one answered false, threw or did not answer in
     * time; true when none is active.
     */
    validate(): Promise<boolean>;
    /**
     * Bring the entries in line with the selection now instead of in the
     * next microtask: an entry that no longer matches drops its address and
     * its contribution before the caller reads the effective address.
     */
    sync?(): void;
    /** The value of the entry `id` goes to null (its element is given `value = null`) and the entry is no longer valid. */
    clearValue?(id: string): void;
    /** `<checkout-shipping>` left the page: the page listeners of the address step go. Writes no signal in the same turn. */
    disconnected?(): void;
}

export const shippingExtensionView = new Signal.State<ShippingExtensionView | null>(null);

/**
 * The placeholders the server skeleton prints for the lazy parts of the
 * shipping step (`checkout.phtml`), taken before the skeleton leaves the
 * page: one node per entry id (`data-hyperion-skeleton-extension`, a kit
 * under the rates or the pickup panel in the place of the address), the
 * part of the skeleton that holds the nodes under the rates
 * (`data-hyperion-skeleton-part` of their parent), and the part of the
 * delivery mode control (`delivery-mode`). The first frame draws a part
 * where the host or the control will be, and the node of the entry that
 * replaces the address; the host draws the node of an entry until its
 * element is there. A node or a part, once released, is not drawn again.
 * They are the server's own DOM nodes, moved, never rebuilt. One map: a
 * part is kept under `part:<name>`, which no entry id can be.
 */
const skeletons = new Map<string, HTMLElement>();

export function holdExtensionSkeletons(root: ParentNode): void {
    for (const node of root.querySelectorAll<HTMLElement>('[data-hyperion-skeleton-extension]')) {
        skeletons.set(node.dataset.hyperionSkeletonExtension!, node);
        const part = node.parentElement?.dataset.hyperionSkeletonPart;
        if (part !== undefined) skeletons.set(`part:${part}`, node.parentElement!);
    }
    const control = root.querySelector<HTMLElement>('[data-hyperion-skeleton-part="delivery-mode"]');
    if (control !== null) skeletons.set('part:delivery-mode', control);
}

export const skeletonPart = (name: string): HTMLElement | null => skeletons.get(`part:${name}`) ?? null;

export const skeletonNode = (id: string): HTMLElement | null => skeletons.get(id) ?? null;

/** Forgets the node of `id`, or every node and part without an id. */
export const releaseSkeletons = (id?: string): unknown => (id === undefined ? skeletons.clear() : skeletons.delete(id));

/** Forgets the part `name`. */
export const releaseSkeletonPart = (name: string): unknown => skeletons.delete(`part:${name}`);

type Selected = { readonly carrier_code: string; readonly method_code: string } | null;

/** What an extension says about the delivery, under the shipping total. */
export interface ShippingSummary {
    readonly label: string;
    readonly lines: readonly string[];
}

const MAX_SUMMARY_LINES = 3;

/**
 * The `summary` of a value as plain text: the label and at most three
 * lines, control characters dropped and trimmed. Null when it is not a
 * record or says nothing (the server counts the summary lines it reserves
 * by the same rule).
 */
export function cleanSummary(raw: unknown): ShippingSummary | null {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const { label: rawLabel, lines: rawLines } = raw as { label?: unknown; lines?: unknown };
    const label = plainMessage(rawLabel) ?? '';
    const lines = (Array.isArray(rawLines) ? rawLines as unknown[] : [])
        .map((line) => plainMessage(line))
        .filter((line): line is string => line !== null)
        .slice(0, MAX_SUMMARY_LINES);
    return label !== '' || lines.length > 0 ? { label, lines } : null;
}

/**
 * The line of a summary in the totals list: one line of 1rem that never
 * wraps, whatever the width (a text that does not fit is cut, the whole
 * text is its `title`), so the server reserves it with a bar of the same
 * height. The label is the term and the lines are its description, one
 * text on the screen, so assistive technology reads the label once.
 */
export function summaryLine(summary: ShippingSummary): TemplateResult {
    const text = summary.lines.join(', ');
    const label = summary.label && text ? `${summary.label}, ` : summary.label;
    return html`<div class="truncate text-xs text-muted" title=${label + text} data-shipping-extension-summary><dt class="inline">${label}</dt><dd class="inline">${text}</dd></div>`;
}

/**
 * The lines of the summaries that say something, in their order. Only
 * lines, nothing in between: the first frame and the host give the same
 * list, so the lines drawn before the chunk arrived are kept as they are.
 */
export function summaryLines(summaries: Iterable<ShippingSummary | null | undefined>): TemplateResult[] {
    const out: TemplateResult[] = [];
    for (const summary of summaries) if (summary) out.push(summaryLine(summary));
    return out;
}

/**
 * Before the chunk installed its view: the summary lines of the values the
 * quote holds (`value` of the entries in the configuration) for the entries
 * that apply to `selected`, lowest `sortOrder` first, one per entry id
 * (the last value of an id wins), as the host will draw them.
 */
export function configSummaryLines(selected: Selected): TemplateResult[] {
    const list: unknown = peekCheckoutConfig()?.hyperion?.shippingExtensions;
    if (!Array.isArray(list)) return [];
    const byId = new Map<string, ShippingSummary | null>();
    // A stable sort: entries of the same `sortOrder` keep the order of the list.
    (list as Array<ShippingExtensionConfig | null>)
        .filter((entry): entry is ShippingExtensionConfig => !!entry && typeof entry.id === 'string' && entry.id !== ''
            && matchesShippingMethod(entry.match, selected))
        .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0))
        .forEach((entry) => byId.set(entry.id, cleanSummary((entry.value as { summary?: unknown } | null | undefined)?.summary)));
    return summaryLines(byId.values());
}

/** One part of a match without the chunk's matcher: a pattern (`/.../`) is not evaluated and counts as fitting. */
const fits = (rule: string | null | undefined, code: string): boolean => !rule || rule === '*' || rule.startsWith('/') || rule === code;

/**
 * Without the chunk (not arrived yet, or it could not be loaded): whether
 * a required entry of the configuration may apply to `selected`, so its
 * shipping save is held.
 */
export function configHoldsSave(selected: Selected): boolean {
    return (peekCheckoutConfig()?.hyperion?.shippingExtensions ?? []).some((entry) => entry.required
        && (!entry.match || selected === null || (fits(entry.match.carrier, selected.carrier_code) && fits(entry.match.method, selected.method_code))));
}

/**
 * The chunk could not be loaded: a rate a required entry may apply to
 * stays held and Place Order says why ("This delivery option could not be
 * loaded."); every other rate is saved and ordered as usual.
 */
export function shippingExtensionsUnavailable(): void {
    // No element will take the place of a placeholder; the control is a chunk of its own.
    const control = skeletonPart('delivery-mode');
    releaseSkeletons();
    if (control !== null) skeletons.set('part:delivery-mode', control);
    const store = getStore();
    // No host to give the address back when the rate changes: an override the
    // page started with (`store/hydrate.ts`) goes, the editor shows its address.
    if (store.shippingAddressOverride.get() !== null) store.shippingAddressOverride.set(null);
    const gate = (held: boolean): void => shippingExtensionsValid.set(held ? t('Hyperion_Checkout::shipping_extension_failed') : null);
    const read = (): boolean => configHoldsSave(store.selectedShippingMethod.get());
    gate(read());
    watchValue(read, gate);
}
