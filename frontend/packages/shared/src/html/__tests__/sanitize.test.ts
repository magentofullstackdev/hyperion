// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect } from 'vitest';
import {
    MESSAGE_TAGS,
    RICH_TEXT_TAGS,
    htmlToText,
    sanitizeHtml,
    sanitizeMessageHtml,
} from '../sanitize.js';

const LINK_ATTRIBUTES = new Set(['href', 'title', 'rel', 'target']);

/** Every element and attribute of a sanitized string, parsed again. */
function inspect(html: string): { tags: string[]; attributes: string[] } {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const elements = Array.from(doc.body.firstElementChild?.querySelectorAll('*') ?? []);
    return {
        tags: elements.map((element) => element.tagName.toLowerCase()),
        attributes: elements.flatMap((element) => Array.from(element.attributes).map((attribute) => attribute.name)),
    };
}

describe('sanitizeHtml', () => {
    test('keeps the rich text elements and drops their attributes', () => {
        expect(sanitizeHtml('<p class="lead" style="color:red" onclick="steal()">Hello <strong id="x">you</strong></p>'))
            .toBe('<p>Hello <strong>you</strong></p>');
        expect(sanitizeHtml('<ul><li>One</li><li><em>Two</em></li></ul><h2 data-x="1">Title</h2>'))
            .toBe('<ul><li>One</li><li><em>Two</em></li></ul><h2>Title</h2>');
    });

    test('unwraps an element outside the allowlist and keeps its children', () => {
        expect(sanitizeHtml('<section><article>Text <b>bold</b></article></section>')).toBe('Text <b>bold</b>');
        expect(sanitizeHtml('<font color="red">Red</font> and <img src="x" onerror="alert(1)">'))
            .toBe('Red and ');
        expect(sanitizeHtml('<b>kept</b><i>unwrapped</i>', { tags: ['b'] })).toBe('<b>kept</b>unwrapped');
    });

    test('discards code and foreign markup with everything inside it', () => {
        const discarded = [
            '<script>alert(1)</script>',
            '<style>p { color: red }</style>',
            '<template><p>hidden</p></template>',
            '<noscript><p>fallback</p></noscript>',
            '<iframe src="https://evil.example/"></iframe>',
            '<object data="x.swf">object text</object>',
            '<embed src="x.swf">',
            '<svg><a href="https://evil.example/">svg link</a></svg>',
            '<svg><foreignObject><p>inside</p></foreignObject></svg>',
            '<math><mi>x</mi></math>',
            '<textarea><b>typed</b></textarea>',
            '<title>Title</title>',
        ];
        for (const input of discarded) {
            expect(sanitizeHtml(`<p>before${input}after</p>`), input).toBe('<p>beforeafter</p>');
        }
    });

    test('drops comments and keeps escaped markup as text', () => {
        expect(sanitizeHtml('a<!-- <script>alert(1)</script> -->b')).toBe('ab');
        expect(sanitizeHtml('&lt;script&gt;alert(1)&lt;/script&gt; &amp; more'))
            .toBe('&lt;script&gt;alert(1)&lt;/script&gt; &amp; more');
    });

    test('returns an empty string for empty or missing input', () => {
        expect(sanitizeHtml('')).toBe('');
        expect(sanitizeHtml(null as unknown as string)).toBe('');
        expect(sanitizeHtml(undefined as unknown as string)).toBe('');
    });

    test('closes the elements an unbalanced input leaves open', () => {
        expect(sanitizeHtml('<p>open')).toBe('<p>open</p>');
        expect(sanitizeHtml('<ul><li>a<li>b</ul>')).toBe('<ul><li>a</li><li>b</li></ul>');
        expect(sanitizeHtml('<strong>bold')).toBe('<strong>bold</strong>');
    });

    test('removes a link target with an unsafe scheme, whatever its case and whitespace', () => {
        const unsafe = [
            'javascript:alert(1)',
            'JaVaScRiPt:alert(1)',
            '  javascript:alert(1)  ',
            'java\tscript:alert(1)',
            'java\nscript:alert(1)',
            '\u0001javascript:alert(1)',
            'javascript&colon;alert(1)',
            '&#106;avascript:alert(1)',
            'jav&#x09;ascript:alert(1)',
            'vbscript:msgbox(1)',
            'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
            'file:///etc/passwd',
        ];
        for (const href of unsafe) {
            const out = sanitizeHtml(`<a href="${href}">link</a>`);
            expect(out, JSON.stringify(href)).toBe('<a>link</a>');
        }
    });

    test('keeps http, https, mailto, tel and relative link targets', () => {
        expect(sanitizeHtml('<a href="/customer/account/">Account</a>')).toBe('<a href="/customer/account/">Account</a>');
        expect(sanitizeHtml('<a href="#reviews">Reviews</a>')).toBe('<a href="#reviews">Reviews</a>');
        expect(sanitizeHtml('<a href="mailto:help@shop.example">Mail</a>')).toBe('<a href="mailto:help@shop.example">Mail</a>');
        expect(sanitizeHtml('<a href="tel:+390000000">Call</a>')).toBe('<a href="tel:+390000000">Call</a>');
        expect(sanitizeHtml('<a href="HTTPS://shop.example/">Home</a>'))
            .toBe('<a href="HTTPS://shop.example/" rel="noopener noreferrer">Home</a>');
    });

    test('gives an absolute http(s) link noopener noreferrer, replacing its own rel', () => {
        expect(sanitizeHtml('<a href="https://partner.example/" rel="opener" title="Partner">Partner</a>'))
            .toBe('<a href="https://partner.example/" rel="noopener noreferrer" title="Partner">Partner</a>');
        expect(sanitizeHtml('<a href="//partner.example/">Protocol relative</a>'))
            .toBe('<a href="//partner.example/">Protocol relative</a>');
    });

    test('keeps only target="_blank", and a link that opens a new tab gets noopener noreferrer', () => {
        expect(sanitizeHtml('<a href="/faq" target="_blank">FAQ</a>'))
            .toBe('<a href="/faq" target="_blank" rel="noopener noreferrer">FAQ</a>');
        for (const target of ['_self', '_top', '_parent', 'frame-name', '_BLANK', '']) {
            expect(sanitizeHtml(`<a href="/faq" target="${target}">FAQ</a>`), target).toBe('<a href="/faq">FAQ</a>');
        }
        expect(sanitizeHtml('<a href="javascript:alert(1)" target="_blank">x</a>'))
            .toBe('<a target="_blank" rel="noopener noreferrer">x</a>');
    });

    test('drops every link attribute outside the allowlist', () => {
        expect(sanitizeHtml('<a href="/x" onmouseover="alert(1)" style="x" download ping="https://t.example/">x</a>'))
            .toBe('<a href="/x">x</a>');
        expect(sanitizeHtml('<a href="/x" title="T" rel="nofollow">x</a>', { linkAttributes: ['href'] }))
            .toBe('<a href="/x">x</a>');
    });

    test('leaves only allowed elements and link attributes for hostile input', () => {
        const hostile = [
            '<img src=x onerror=alert(1)>',
            '<p onclick="x"><a href="javascript:x" onfocus="y" autofocus>z</a></p>',
            '<div><svg onload="alert(1)"><use href="#x"/></svg></div>',
            '<a href="https://x.example/"><form action="https://x.example/"><input name="q"><button>Go</button></form></a>',
            '<table><tr><td><a href="/ok">cell</a></td></tr></table>',
            '<video><source onerror="alert(1)"></video><details open ontoggle="alert(1)">d</details>',
            '"><script>alert(1)</script><b onmouseover=alert(1)>b</b>',
        ];
        for (const input of hostile) {
            const { tags, attributes } = inspect(sanitizeHtml(input));
            for (const tag of tags) expect(RICH_TEXT_TAGS, `${input}: ${tag}`).toContain(tag);
            for (const attribute of attributes) expect(LINK_ATTRIBUTES.has(attribute), `${input}: ${attribute}`).toBe(true);
        }
    });
});

describe('sanitizeMessageHtml', () => {
    test('keeps the elements core messages allow and unwraps the rest', () => {
        expect(sanitizeMessageHtml('<p>You added <a href="/checkout/cart/">Bag</a> to your <strong>cart</strong>.</p>'))
            .toBe('You added <a href="/checkout/cart/">Bag</a> to your <strong>cart</strong>.');
        const { tags } = inspect(sanitizeMessageHtml('<h1>t</h1><ul><li>x</li></ul><div><span>ok</span></div>'));
        for (const tag of tags) expect(MESSAGE_TAGS).toContain(tag);
    });

    test('allows only http(s) and relative links, without title, rel or target', () => {
        expect(sanitizeMessageHtml('<a href="mailto:a@b.example" title="t" target="_blank">mail</a>')).toBe('<a>mail</a>');
        expect(sanitizeMessageHtml('<a href="tel:+1">call</a>')).toBe('<a>call</a>');
        expect(sanitizeMessageHtml('<a href="https://shop.example/x" rel="opener">x</a>'))
            .toBe('<a href="https://shop.example/x" rel="noopener noreferrer">x</a>');
    });
});

describe('htmlToText', () => {
    test('reads the text, line breaks as commas, whitespace collapsed', () => {
        expect(htmlToText('Red<br />Large<br>  Cotton ')).toBe('Red, Large, Cotton');
        expect(htmlToText('1 x Strap <span class="price">$10.00</span>')).toBe('1 x Strap $10.00');
        expect(htmlToText('Gift <br>wrap')).toBe('Gift, wrap');
    });

    test('leaves out the content of code and foreign markup', () => {
        expect(htmlToText('Size <script>alert(1)</script><style>b{}</style>M<svg><text>svg</text></svg>')).toBe('Size M');
    });

    test('returns an empty string for empty or missing input', () => {
        expect(htmlToText('')).toBe('');
        expect(htmlToText(undefined as unknown as string)).toBe('');
        expect(htmlToText('&lt;b&gt;')).toBe('<b>');
    });
});
