# Third-party notices

The committed build assets under `app/design/frontend/Magentofullstackdev/hyperion/web/`
and `app/code/Magentofullstackdev/HyperionCheckout/view/frontend/web/` bundle the
libraries below. Their full license texts ship inside the two Composer packages
that carry a bundle, in a file the frontend build writes next to the assets
(`rollup-plugin-license` through `frontend/build/third-party-licenses.ts`), so a
Composer consumer never needs the npm packages:

- `app/design/frontend/Magentofullstackdev/hyperion/web/THIRD_PARTY_LICENSES.txt`
  (theme bundle: lit, lit-html, lit-element, @lit/reactive-element, htmx.org, photoswipe)
- `app/code/Magentofullstackdev/HyperionCheckout/view/frontend/web/THIRD_PARTY_LICENSES.txt`
  (checkout bundle: lit, lit-html, lit-element, @lit/reactive-element, @lit-labs/signals, signal-polyfill)

| Library | License | Use |
|---|---|---|
| lit, lit-html, lit-element, @lit/reactive-element | BSD-3-Clause | Web components |
| htmx.org | 0BSD | HTML over the wire |
| photoswipe | MIT | Product gallery lightbox |
| @lit-labs/signals | BSD-3-Clause | Checkout state |
| signal-polyfill | Apache-2.0 | Checkout state |

Icons drawn in the templates, the icon sprite and the components (some of them
adapted):

| Source | License | Use |
|---|---|---|
| [Heroicons](https://github.com/tailwindlabs/heroicons) 1 and 2 | MIT | Most of the interface icons |

The license text of Heroicons:

```text
MIT License

Copyright (c) 2020 Refactoring UI Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Build-time tools (never part of a shipped asset; their licenses are in the npm
packages of the `frontend/` workspace):

| Tool | License | Use |
|---|---|---|
| tailwindcss, @tailwindcss/typography, postcss, autoprefixer | MIT | CSS |
| vite, rollup-plugin-license | MIT | Build |
| vitest, happy-dom, jsdom, @playwright/test, axe-core | MIT / MIT / MIT / Apache-2.0 / MPL-2.0 | Tests and checks |

Sample data patches reference product images of the Magento Luma sample data,
which stay under their own license and are not distributed here.
