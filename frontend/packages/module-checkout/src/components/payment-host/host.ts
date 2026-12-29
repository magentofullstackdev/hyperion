// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The part of the payment host every checkout page loads: it knows when to
 * fetch the rest (`mount.ts`, a chunk of its own with the element contexts,
 * the loader and the order pipeline) and forwards to it.
 *
 * The host chunk and the module of an entry are requested:
 *   - before the first render, when a method is already selected (the
 *     mount waits for it, see `paymentHostBeforeMount()`), so the body of
 *     that row is part of the first frame;
 *   - when an eager entry's method appears in the offered list (the
 *     first-party gateways: their rows need `canMakePayment()`);
 *   - when a row is selected;
 *   - on idle after the mount (the host always, the module of the
 *     preselected method with it).
 *
 * Without the host chunk no row has a body and no order can be placed: the
 * payment section says so when a method needs it (`reportMissing()`), and so
 * does Place Order. A prefetch no method waits for only logs.
 */
import { Signal } from 'signal-polyfill';

import type { PlaceOrderOutcome } from '../../../extension-api.js';
import { NetworkError } from '../../api/errors.js';
import { peekCheckoutConfig } from '../../bootstrap-config.js';
import { getStore } from '../../store/index.js';
import type { PrepareOrderBlockReason } from '../../store/flow-actions.js';
import { clearFailure, reportFailure } from '../../store/section-status.js';
import type { RecaptchaAction } from '../../types/captcha.js';
import type { CheckoutErrorKind } from '../../types/errors.js';
import type { PaymentMethodConfig } from '../../types/payment.js';
import type { SectionStatusSource } from '../../types/section.js';
import { t } from '../../utils/i18n.js';
import { reloadPage } from '../../utils/navigate.js';
import { matchEntry, type PaymentEntry } from './entries.js';
import { entryState } from './row-state.js';

export type HostModule = typeof import('./mount.js');

/** What a press of the checkout's Place Order button led to. */
export type ButtonPlaceOrderResult =
    | { readonly status: 'blocked'; readonly reason: PrepareOrderBlockReason }
    | { readonly status: 'done'; readonly outcome: PlaceOrderOutcome };

/** The host chunk once it arrived: a signal, so the payment components render again then. */
const loaded = new Signal.State<HostModule | null>(null);
let loading: Promise<HostModule> | null = null;

/**
 * The import of the host chunk, registered by `importer.ts`. That module
 * belongs to the application chunk: an `import()` written here, in a module
 * of the entry, would make the build split everything the host chunk shares
 * with the application chunk into chunks of their own.
 */
let importHost: (() => Promise<HostModule>) | null = null;

export function registerHostImporter(importer: () => Promise<HostModule>): void {
    importHost = importer;
}

/** The host chunk, once it arrived; null before. Reads a signal. */
export function paymentHostNow(): HostModule | null {
    return loaded.get();
}

/**
 * The build announces a failed import as `vite:preloadError`, and the theme
 * answers it: it reloads a page nobody has used yet, once, and shows a toast
 * on any other. Once the payment section is on the page its message says
 * what is missing, and the toast would say it again.
 */
function answerPreloadError(event: Event): void {
    if (document.querySelector('hc-section-status') !== null) event.stopImmediatePropagation();
}

export function loadPaymentHost(): Promise<HostModule> {
    const host = loaded.get();
    if (host !== null) return Promise.resolve(host);
    if (loading === null) {
        if (importHost === null) return Promise.reject(new Error('the payment host is not registered'));
        window.addEventListener('vite:preloadError', answerPreloadError, true);
        loading = importHost().finally(() => {
            window.removeEventListener('vite:preloadError', answerPreloadError, true);
        }).then((mod) => {
            // A listener that called the failure off leaves an import without a module.
            if (!mod) throw new Error('the import was called off');
            loaded.set(mod);
            if (missing) {
                missing = false;
                // The eager entries were asked for while there was nothing to load them with.
                asked.clear();
                clearFailure('payment-host');
                clearFailure('order');
            }
            return mod;
        }).catch((err: unknown) => {
            loading = null;
            console.error('[hyperion-checkout] the payment host could not be loaded', err);
            throw err;
        });
    }
    return loading;
}

/** The page says that the host chunk is missing. */
let missing = false;

/** A pressed "Try again" is under way: a second one could load the page again under the order of the first. */
let retrying = false;

/**
 * Whether a fresh page can help: the store answers. Safari (26) remembers a
 * module one of whose own imports failed: it asks the network for neither
 * again, in this page, after a reload and in the next page of the tab, until
 * something else reads the missing file. So the files the page preloads are
 * read first, whatever becomes of each.
 */
async function storeAnswers(): Promise<boolean> {
    const files = document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]');
    await Promise.all(Array.from(files, (link) => fetch(link.href).then((file) => file.blob()).catch(() => null)));
    return fetch(window.location.href, { method: 'HEAD' }).then((page) => page.ok, () => false);
}

function freshPageCanHelp(limitMs = 10_000): Promise<boolean> {
    return Promise.race([storeAnswers(), new Promise<boolean>((resolve) => { setTimeout(resolve, limitMs, false); })]);
}

/**
 * A pressed "Try again": import the host again and run `done` when it is
 * there. When it does not come the page is loaded again, if the store answers
 * (the draft keeps what was typed): Safari needs it, and so does a page whose
 * files a deploy replaced.
 */
async function tryAgain(section: 'payment-host' | 'order', done: () => void): Promise<void> {
    if (retrying) return;
    retrying = true;
    try {
        await loadPaymentHost();
    } catch (err) {
        const help = await freshPageCanHelp();
        // It may have come meanwhile, for a row that rendered: then the page stays.
        if (loaded.get() === null) {
            if (help) {
                // The page lives on until the answer: no order may start on it.
                loading = new Promise(() => undefined);
                reloadPage();
            } else {
                reportMissing(section, err, 'action', done);
            }
            return;
        }
    } finally {
        retrying = false;
    }
    done();
}

/**
 * Show in `section` that the host chunk could not be loaded, with "Try
 * again". A retry the shopper did not press only asks for the host again.
 */
function reportMissing(section: 'payment-host' | 'order', err: unknown, source: SectionStatusSource, done: () => void): void {
    missing = true;
    // Every row that renders asks for the host: one message, one event.
    if (source === 'background' && getStore().sectionStatus.get()[section] !== null) return;
    reportFailure(section, {
        kind: new NetworkError(err).kind,
        message: t(section === 'order' ? 'Hyperion_Checkout::order_not_placed_network' : 'Hyperion_Checkout::payment_renderer_failed'),
    }, {
        source,
        retry: (pressed) => {
            if (pressed) void tryAgain(section, done);
            else void loadPaymentHost().catch(() => undefined);
        },
    });
}

/** The message and its button are gone: the focus goes to the chosen method, else to the first that can be chosen. */
function focusMethod(): void {
    const radio = 'input[name="payment_method"]:not(:disabled)';
    (document.querySelector<HTMLElement>(`${radio}:checked`) ?? document.querySelector<HTMLElement>(radio))?.focus();
}

/** Load the module of an entry (the host first, whose failure the payment section shows); the loader logs its own. */
export function loadEntry(entry: PaymentEntry): Promise<void> {
    if (entryState(entry.id).load !== 'idle' && entryState(entry.id).load !== 'loading') return Promise.resolve();
    return loadPaymentHost().then(
        (host) => host.loadEntry(entry).then(() => undefined),
        (err: unknown) => reportMissing('payment-host', err, 'background', focusMethod)
    );
}

const asked = new Set<string>();

/** Request the modules of the eager entries of the offered methods. */
export function ensureEntriesFor(methods: readonly PaymentMethodConfig[]): void {
    for (const method of methods) {
        const entry = matchEntry(method.code);
        if (entry === null || !entry.eager || asked.has(entry.id)) continue;
        asked.add(entry.id);
        void loadEntry(entry);
    }
}

function whenIdle(run: () => void): void {
    const idle = (window as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
        .requestIdleCallback;
    if (typeof idle === 'function') {
        idle(run, { timeout: 2000 });
    } else {
        setTimeout(run, 200);
    }
}

/**
 * Prefetch, on idle, the host (every order goes through its pipeline) and
 * the module of the selected method.
 */
export function prefetchSelected(): void {
    whenIdle(() => {
        const code = getStore().selectedPaymentMethod.get();
        const entry = code === null ? null : matchEntry(code);
        if (entry !== null) {
            void loadEntry(entry);
        } else {
            void loadPaymentHost().catch(() => undefined);
        }
    });
}

/**
 * What the mount waits for (at most `limitMs`; the rows then get their
 * bodies when the chunk arrives):
 *   - with a method already selected, the host chunk, so the selected row
 *     has its body in the first frame, and the module of the method's entry
 *     unless it is an eager gateway entry (a gateway shows its placeholder,
 *     or its fields once its module arrives, as it did before the host);
 *   - on a store that shows the diagnostic rows of unsupported methods, the
 *     host chunk, which draws them.
 * The page preloads the host chunk on the server side twin of the first
 * condition (`ViewModel\CheckoutSkeleton::getBodySections()`).
 */
export function paymentHostBeforeMount(limitMs = 2000): Promise<void> {
    let code: string | null;
    try {
        code = getStore().selectedPaymentMethod.get();
    } catch {
        // No checkout state (a page without the application): nothing to load.
        return Promise.resolve();
    }
    const entry = code === null ? null : matchEntry(code);
    const diagnostics = peekCheckoutConfig()?.hyperion?.debug?.showUnsupportedPayments === true;
    if (entry === null && !diagnostics) {
        prefetchSelected();
        return Promise.resolve();
    }
    const wanted = entry !== null && !entry.eager
        ? loadEntry(entry)
        : loadPaymentHost().then(() => undefined, () => undefined);
    return Promise.race([wanted, new Promise<void>((resolve) => setTimeout(resolve, limitMs))]);
}

/**
 * Place Order of the checkout's button: the order pipeline of the host.
 * Without the host nothing was sent, and the message next to the button says
 * so; its "Try again" presses the button once more.
 */
export async function placeOrderFromButton(): Promise<ButtonPlaceOrderResult> {
    let host: HostModule;
    try {
        host = await loadPaymentHost();
    } catch (err) {
        reportMissing('order', err, 'action', () => {
            document.querySelector<HTMLElement>('[data-hyperion-place-order] button')?.click();
        });
        return { status: 'blocked', reason: 'write-failed' };
    }
    return host.placeOrderFromButton();
}

/**
 * The order request of the selected method was answered with "no order"
 * (also when the quote said so after a lost answer): its element drops
 * its single use state.
 */
export function notifyOrderNotPlaced(): void {
    loaded.get()?.notifyOrderNotPlaced();
}

/**
 * What became of an order request without an order id: the payment host
 * remembers the element of a request that lost its answer, because the
 * store may still place that order.
 */
export function noteOrderAnswer(kind: CheckoutErrorKind): void {
    loaded.get()?.noteOrderAnswer(kind);
}

/**
 * The quote says an order exists whose answer this page never got: the
 * element of that request continues it like any placed order. False when no
 * request of this page can have placed it (the caller leaves for the
 * success page).
 */
export function continueRecoveredOrder(): boolean {
    return loaded.get()?.continueRecoveredOrder() ?? false;
}

/**
 * The reCAPTCHA form that protects the order of the selected method: the
 * place order form unless the method's renderer names another one, or
 * none (null).
 */
export function selectedRecaptchaAction(code: string | null): RecaptchaAction | null {
    const entry = code === null ? null : matchEntry(code);
    const pick = entry === null ? null : entryState(entry.id).recaptchaAction;
    return pick === null ? 'place_order' : pick();
}

export function resetPaymentHostForTests(): void {
    asked.clear();
}

/** As on a page the host chunk never reached. */
export function dropPaymentHostForTests(): void {
    loaded.set(null);
    loading = null;
    missing = false;
    retrying = false;
}
