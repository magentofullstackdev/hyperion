// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The errors of Braintree Hosted Fields, inside their frames.
 *
 * The text under a field and the group around it are in the page, the input
 * is in a frame of the gateway: nothing of the page describes it. Braintree
 * takes the state and the sentence for the input itself (`aria-invalid` and
 * a message only screen readers get), so a shopper who comes back to the
 * field hears that it is in error, and why.
 */
import type { HostedFieldName, HostedFieldsInstance } from './types.js';

/** What was last sent per field of an instance; a new instance starts clean. */
const sent = new WeakMap<HostedFieldsInstance, Map<HostedFieldName, string>>();

/** Bring each field's input in line with `errors`: its sentence, or '' when the field is fine. */
export function syncHostedFieldErrors(
    instance: HostedFieldsInstance,
    errors: Readonly<Partial<Record<HostedFieldName, string>>>
): void {
    const before = sent.get(instance) ?? new Map<HostedFieldName, string>();
    sent.set(instance, before);
    for (const [name, message] of Object.entries(errors) as Array<[HostedFieldName, string]>) {
        if ((before.get(name) ?? '') === message) continue;
        before.set(name, message);
        const change = message === ''
            ? instance.removeAttribute({ field: name, attribute: 'aria-invalid' })
            : instance.setAttribute({ field: name, attribute: 'aria-invalid', value: 'true' });
        change.catch((err: unknown) => {
            console.error(`[hyperion] the state of the card field "${name}" could not be set`, err);
        });
        instance.setMessage({ field: name, message });
    }
}
