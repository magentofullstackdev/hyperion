// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-messages -- the `mage-messages` cookie is untrusted input.
//
// The allowlist itself is tested in the checkout package
// (src/utils/__tests__/sanitize-message.test.ts, jsdom). happy-dom 14 is not
// a faithful stand-in for the browser here: its DOMParser evaluates scripts
// and its serializer does not escape text, so script evaluation is switched
// off for this file and the assertions read the DOM, not the markup.

import { describe, test, expect, afterEach, beforeAll, afterAll } from 'vitest';
import '../hyperion-messages.js';

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
const polite = () => document.getElementById('hyperion-announce-polite')?.textContent ?? '';
const assertive = () => document.getElementById('hyperion-announce-assertive')?.textContent ?? '';

function setCookie(messages) {
    document.cookie = `mage-messages=${encodeURIComponent(JSON.stringify(messages))}; path=/`;
}

function mount() {
    const element = document.createElement('hyperion-messages');
    element.scrollIntoView = () => {};
    document.body.appendChild(element);
    return element;
}

// What htmx dispatches when a request is over; `headers` are the response headers the listener may read.
function requestFinished(headers = {}) {
    const xhr = { getResponseHeader: (name) => headers[name] ?? null };
    document.body.dispatchEvent(new CustomEvent('htmx:afterRequest', { bubbles: true, detail: { xhr } }));
}

let evaluation;
beforeAll(() => {
    evaluation = window.happyDOM.settings.disableJavaScriptEvaluation;
    window.happyDOM.settings.disableJavaScriptEvaluation = true;
});
afterAll(() => {
    window.happyDOM.settings.disableJavaScriptEvaluation = evaluation;
});

afterEach(async () => {
    // The messages announced in one frame are joined: the next test starts on a new frame.
    await nextFrame();
    document.querySelectorAll('hyperion-messages, #hyperion-announce-polite, #hyperion-announce-assertive').forEach((element) => element.remove());
    document.cookie = 'form_key=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    document.cookie = 'mage-messages=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    delete window.__pwned;
});

describe('<hyperion-messages>', () => {
    test('renders one alert per message and deletes the cookie', () => {
        setCookie([
            { type: 'success', text: 'You added Bag to your <a href="https://shop.example/checkout/cart/">shopping cart</a>.' },
            { type: 'error', text: 'Invalid <strong>login</strong>.' },
            { type: 'error', text: '' },
        ]);
        const alerts = mount().querySelectorAll('[data-tone]');
        expect(alerts.length).toBe(2);
        expect(alerts[0].getAttribute('data-tone')).toBe('success');
        expect(alerts[0].querySelector('a').getAttribute('href')).toBe('https://shop.example/checkout/cart/');
        expect(alerts[0].textContent).toBe('You added Bag to your shopping cart.');
        expect(alerts[1].querySelector('strong').textContent).toBe('login');
        expect(document.cookie).not.toContain('mage-messages=%5B');
    });

    test('a notice prints its text in the strong info ink on the info tint', () => {
        setCookie([{ type: 'notice', text: 'Your wish list is empty.' }]);
        const notice = mount().querySelector('[data-tone="notice"]');
        expect(notice.classList.contains('bg-info/10')).toBe(true);
        expect(notice.classList.contains('text-info-strong')).toBe(true);
        expect(notice.classList.contains('text-info')).toBe(false);
    });

    test('renders a hostile cookie inert', () => {
        window.__pwned = 0;
        setCookie([{
            type: 'error',
            text: 'Hello<img src=x onerror="window.__pwned = 1"><script>window.__pwned = 2</script>'
                + '<a href="javascript:window.__pwned = 3" onclick="window.__pwned = 4">link</a>',
        }]);
        const element = mount();
        const alert = element.querySelector('[data-tone]');
        expect(alert.textContent).toBe('Hellolink');
        expect(alert.querySelector('a').attributes.length).toBe(0);
        expect(alert.querySelectorAll('*').length).toBe(1);
        expect(element.querySelector('img, script')).toBeNull();
        expect(window.__pwned).toBe(0);
    });

    test('skips a message that holds nothing to show', () => {
        setCookie([{ type: 'error', text: '<script>alert(1)</script>' }]);
        expect(mount().querySelector('[data-tone]')).toBeNull();
    });

    test('renders a message cookie that arrives after the element connected when the next htmx request finishes', () => {
        const element = mount();
        expect(element.querySelector('[data-tone]')).toBeNull();
        setCookie([{ type: 'error', text: 'Something went wrong with reCAPTCHA.' }]);
        expect(element.querySelector('[data-tone]')).toBeNull();
        requestFinished();
        const alerts = element.querySelectorAll('[data-tone]');
        expect(alerts.length).toBe(1);
        expect(alerts[0].getAttribute('data-tone')).toBe('error');
        expect(alerts[0].textContent).toBe('Something went wrong with reCAPTCHA.');
        expect(document.cookie).not.toContain('mage-messages=%5B');
    });

    test('renders a late message once even when several htmx requests finish', () => {
        const element = mount();
        setCookie([{ type: 'success', text: 'Thank you for your subscription.' }]);
        requestFinished();
        requestFinished();
        requestFinished();
        expect(element.querySelectorAll('[data-tone]').length).toBe(1);
    });

    test('keeps the messages already on screen when a late one arrives', () => {
        setCookie([{ type: 'success', text: 'First.' }]);
        const element = mount();
        setCookie([{ type: 'error', text: 'Second.' }]);
        requestFinished();
        const texts = [...element.querySelectorAll('[data-tone]')].map((alert) => alert.textContent);
        expect(texts).toEqual(['First.', 'Second.']);
    });

    test('renders a late message in one element only when the page holds two', () => {
        const first = mount();
        const second = mount();
        setCookie([{ type: 'notice', text: 'Only once.' }]);
        requestFinished();
        expect(first.querySelectorAll('[data-tone]').length).toBe(1);
        expect(second.querySelectorAll('[data-tone]').length).toBe(0);
    });

    test('renders nothing and leaves the other cookies alone when no message cookie arrives', () => {
        document.cookie = 'form_key=abc123; path=/';
        const element = mount();
        const before = document.cookie;
        requestFinished();
        requestFinished();
        expect(element.childElementCount).toBe(0);
        expect(document.cookie).toBe(before);
        expect(document.cookie).toContain('form_key=abc123');
    });

    test('leaves the cookie for the next page when the response redirects the browser', () => {
        const element = mount();
        setCookie([{ type: 'error', text: 'Sign in first.' }]);
        requestFinished({ 'HX-Redirect': 'https://shop.example/customer/account/login/' });
        expect(element.querySelector('[data-tone]')).toBeNull();
        expect(document.cookie).toContain('mage-messages=%5B');
    });

    test('stops reading the cookie once it is removed from the page', () => {
        const element = mount();
        element.remove();
        setCookie([{ type: 'error', text: 'Too late.' }]);
        requestFinished();
        expect(element.querySelector('[data-tone]')).toBeNull();
        expect(document.cookie).toContain('mage-messages=%5B');
    });

    describe('announcement', () => {
        // The element as the server prints it, with the messages it already holds.
        function mountWith(html) {
            document.body.insertAdjacentHTML('beforeend', `<hyperion-messages>${html}</hyperion-messages>`);
            return document.body.lastElementChild;
        }

        test('a message of the cookie is not a live region of its own and is announced once through the polite region', async () => {
            setCookie([{ type: 'success', text: 'You added Bag to your <a href="https://shop.example/">cart</a>.' }]);
            const element = mount();
            await nextFrame();
            expect(element.querySelector('[role], [aria-live]')).toBeNull();
            expect(polite()).toBe('You added Bag to your cart.');
            expect(assertive()).toBe('');
        });

        test('an error is announced through the assertive region', async () => {
            setCookie([{ type: 'error', text: 'Invalid login.' }]);
            mount();
            await nextFrame();
            expect(assertive()).toBe('Invalid login.');
            expect(polite()).toBe('');
        });

        test('several messages that arrive together are one announcement, assertive when one is an error', async () => {
            setCookie([{ type: 'success', text: 'First.' }, { type: 'error', text: 'Second.' }]);
            mount();
            await nextFrame();
            expect(assertive()).toBe('First. Second.');
            expect(polite()).toBe('');
        });

        test('a late message is announced alone, without the ones already on screen', async () => {
            setCookie([{ type: 'success', text: 'First.' }]);
            mount();
            await nextFrame();
            setCookie([{ type: 'notice', text: 'Second.' }]);
            requestFinished();
            await nextFrame();
            expect(polite()).toBe('Second.');
        });

        test('a message the server printed is announced together with those of the cookie', async () => {
            setCookie([{ type: 'success', text: 'From the cookie.' }]);
            mountWith('<div data-tone="notice"> From the\n server. </div>');
            await nextFrame();
            expect(polite()).toBe('From the server. From the cookie.');
        });

        test('two elements that connect in the same task are both announced, in page order, once each', async () => {
            setCookie([{ type: 'success', text: 'You added Bag to your cart.' }]);
            const writes = [];
            const record = () => {
                for (const id of ['hyperion-announce-polite', 'hyperion-announce-assertive']) {
                    const text = document.getElementById(id)?.textContent;
                    if (text) writes.push(text);
                }
            };
            const observer = new MutationObserver(record);
            observer.observe(document.body, { childList: true, characterData: true, subtree: true });
            document.body.insertAdjacentHTML('beforeend', '<hyperion-messages></hyperion-messages>'
                + '<hyperion-messages><div data-tone="notice">Minimum order amount is $50.</div></hyperion-messages>');
            await nextFrame();
            await nextFrame();
            observer.disconnect();
            expect(polite()).toBe('You added Bag to your cart. Minimum order amount is $50.');
            expect(assertive()).toBe('');
            expect(writes).toEqual(['You added Bag to your cart. Minimum order amount is $50.']);
        });

        test('an error in one of two elements that connect together makes the joined announcement assertive', async () => {
            document.body.insertAdjacentHTML('beforeend', '<hyperion-messages><div data-tone="success">Saved.</div></hyperion-messages>'
                + '<hyperion-messages><div data-tone="error">Minimum order amount is $50.</div></hyperion-messages>');
            await nextFrame();
            expect(assertive()).toBe('Saved. Minimum order amount is $50.');
            expect(polite()).toBe('');
        });

        test('messages of a later frame are announced alone', async () => {
            mountWith('<div data-tone="success">First.</div>');
            await nextFrame();
            mountWith('<div data-tone="notice">Second.</div>');
            await nextFrame();
            expect(polite()).toBe('Second.');
        });

        test('a printed message that is a live region itself is left to the browser', async () => {
            mountWith('<div role="alert" data-tone="error">Read by its own role.</div>');
            await nextFrame();
            expect(assertive()).toBe('');
            expect(polite()).toBe('');
        });

        test('moving the element in the page does not repeat the printed messages', async () => {
            const element = mountWith('<div data-tone="success">Saved.</div>');
            await nextFrame();
            document.getElementById('hyperion-announce-polite').textContent = '';
            document.body.prepend(element);
            await nextFrame();
            expect(polite()).toBe('');
        });

        test('without a message the regions stay silent', async () => {
            mount();
            requestFinished();
            await nextFrame();
            expect(polite()).toBe('');
            expect(assertive()).toBe('');
        });
    });
});
