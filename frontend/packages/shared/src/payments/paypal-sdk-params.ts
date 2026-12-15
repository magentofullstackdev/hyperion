// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Loads the PayPal JS SDK from the script parameters a server hands over as
 * a list (`[{ name, value }]`, the shape Payment Services and PayPal Express
 * configurations use): ONE `src` entry, the full SDK URL over https, plus
 * `data-*` attributes. Any other name, a second `src`, or a URL that is not
 * https is refused before a script is requested.
 *
 * The script is loaded through the caller's `loadScript()` (the one of a
 * checkout or express context: the page's CSP nonce, one request per URL)
 * with `data-namespace` set to the given namespace, so the SDK lands in
 * `window[namespace]` and never replaces the global of another PayPal
 * configuration on the page (`paypal-namespaces.ts`). The `nonce` option,
 * when given, becomes `data-csp-nonce`, the nonce the SDK puts on the styles
 * it injects. Both override an entry of the same name in the list.
 *
 * One promise per namespace: later callers share it, whatever list they pass.
 * A script that fails to load, or that loads without defining its
 * namespace, is forgotten, so the next call requests it again.
 */
export {
    BRAINTREE_PAYPAL_NAMESPACE,
    PAYMENT_SERVICES_APPLE_PAY_NAMESPACE,
    PAYMENT_SERVICES_BUTTONS_NAMESPACE,
    PAYMENT_SERVICES_GOOGLE_PAY_NAMESPACE,
    PAYMENT_SERVICES_MESSAGES_NAMESPACE,
    PAYPAL_EXPRESS_NAMESPACE,
} from './paypal-namespaces.js';

export interface PaypalSdkParam {
    readonly name: string;
    readonly value: string;
}

export interface PaypalSdkLoadOptions {
    /** The global the SDK is bound to: one of the constants of `paypal-namespaces.ts`. */
    readonly namespace: string;
    readonly loadScript: (url: string, attributes?: Readonly<Record<string, string>>) => Promise<void>;
    /** The page's CSP nonce, for the styles the SDK injects; null or absent for none. */
    readonly nonce?: string | null;
}

export class PaypalSdkParamsError extends Error {
    public constructor(message: string) {
        super(message);
        this.name = 'PaypalSdkParamsError';
    }
}

const DATA_ATTRIBUTE = /^data-[a-z0-9-]+$/;
const NAMESPACE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

const pending = new Map<string, Promise<unknown>>();

function readScript(params: readonly PaypalSdkParam[]): { src: string; attributes: Record<string, string> } {
    let src: string | null = null;
    const attributes: Record<string, string> = {};
    for (const param of params) {
        const name = typeof param?.name === 'string' ? param.name : '';
        const value = typeof param?.value === 'string' ? param.value : null;
        if (value === null) throw new PaypalSdkParamsError(`the PayPal SDK parameter "${name}" has no text value`);
        if (name === 'src') {
            if (src !== null) throw new PaypalSdkParamsError('the PayPal SDK parameters hold more than one src');
            src = value;
        } else if (DATA_ATTRIBUTE.test(name)) {
            attributes[name] = value;
        } else {
            throw new PaypalSdkParamsError(`the PayPal SDK parameter "${name}" is neither src nor a data attribute`);
        }
    }
    if (src === null) throw new PaypalSdkParamsError('the PayPal SDK parameters hold no src');
    let url: URL;
    try {
        url = new URL(src);
    } catch {
        throw new PaypalSdkParamsError('the PayPal SDK src is not an absolute URL');
    }
    if (url.protocol !== 'https:') throw new PaypalSdkParamsError('the PayPal SDK src is not an https URL');
    return { src: url.href, attributes };
}

/** Load the SDK described by `params` into `window[namespace]` and resolve with it. */
export function loadPaypalSdkFromParams<T = unknown>(
    params: readonly PaypalSdkParam[],
    options: PaypalSdkLoadOptions
): Promise<T> {
    const namespace = options.namespace;
    if (!NAMESPACE.test(namespace)) {
        return Promise.reject(new PaypalSdkParamsError(`"${namespace}" is not a usable PayPal SDK namespace`));
    }
    const known = pending.get(namespace);
    if (known) return known as Promise<T>;
    let script: { src: string; attributes: Record<string, string> };
    try {
        script = readScript(params);
    } catch (err) {
        return Promise.reject(err);
    }
    const attributes: Record<string, string> = { ...script.attributes, 'data-namespace': namespace };
    if (options.nonce) attributes['data-csp-nonce'] = options.nonce;
    const promise = options.loadScript(script.src, attributes).then(() => {
        const sdk = (window as unknown as Record<string, unknown>)[namespace];
        if (sdk === undefined || sdk === null) {
            throw new PaypalSdkParamsError(`the PayPal SDK loaded without defining window.${namespace}`);
        }
        return sdk as T;
    });
    pending.set(namespace, promise);
    promise.catch(() => {
        if (pending.get(namespace) === promise) pending.delete(namespace);
    });
    return promise;
}

/** Forget every SDK promise (tests only). */
export function resetPaypalSdkParamsForTests(): void {
    pending.clear();
}
