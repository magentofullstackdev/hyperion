# Accessibility

Hyperion 0.9.0-beta.10 **partially conforms to WCAG 2.2 Level AA**: three
success criteria are not fully met on the surfaces listed under
[Known gaps](#known-gaps), and one situation was not verified. The
evaluation ran from 2026-12-03 to 2026-12-22 on the configuration described
below.

"Partially conforms" is the wording of the guidelines for content that does
not meet every criterion. This page says what was evaluated, how, what was
found and what stays with the merchant. The verdict per success criterion is
in the [conformance report](./accessibility-conformance-report.md).

## The claim

| Component | Value |
|---|---|
| Date | 2026-12-22 (evaluation from 2026-12-03 to 2026-12-22) |
| Guidelines | Web Content Accessibility Guidelines 2.2, W3C Recommendation, <https://www.w3.org/TR/WCAG22/> |
| Level | AA: the 31 Level A and the 24 Level AA success criteria of version 2.2 (4.1.1 Parsing is obsolete in 2.2 and was not evaluated) |
| Verdict | Partially conforms |
| Product | The Hyperion theme and module suite, version 0.9.0-beta.10 |
| Technologies relied upon | HTML, CSS, JavaScript, WAI-ARIA, SVG |
| Browsers | Chromium (the automated gates and the manual review), Chrome 159 on Windows 11 and on Android 17 (the screen reader passes), Firefox 155 (targeted checks of the keyboard behavior only) |
| Assistive technology | NVDA 2026.3 with Chrome 159 on Windows 11; TalkBack 17.2 with Chrome 159 on Android 17 (a Samsung Galaxy S26 Ultra) |

### Scope

The page types and processes of a storefront that runs the theme and the
modules of the suite:

- **Shell and navigation:** header, skip link, search field and its
  suggestions, store and currency switchers, the menu (pointer, keyboard,
  touch), the navigation drawer, the account menu, the mini-cart, footer,
  cookie notice, notifications, breadcrumbs, the 404 page and the fallback
  pages, catalog mode.
- **Catalog:** home, category and search results (toolbar, sorting, filters
  and the filter drawer, paging and automatic loading), product tiles, the
  quick add dialog, the product page of every product type (gallery,
  lightbox, options, quantity, tabs, the review form, related products),
  compare, wish list, CMS pages and the PageBuilder content types as the
  theme renders them.
- **Cart and checkout:** the cart page, the checkout in every state (sign-in
  prompt, email, addresses with their errors, shipping methods, delivery and
  pickup options, the payment list, agreements, Place Order with a missing
  field, an order error, the expired session dialog), the express buttons,
  the wallet review pages, the success page.
- **Account:** sign in, registration, password reset, the dashboard, the
  address book, orders and their documents, reorder, wish list, newsletter,
  stored payment methods, downloadable products, the contact form; on
  Mage-OS 4 also passkeys and return requests.

The purchase process was evaluated from the first page to the confirmation
with the offline payment methods (check or money order, bank transfer),
which keep the whole process inside Hyperion's markup.

### Configuration that was evaluated

- The theme without a child theme, with its default design tokens, on the
  Magento sample data; the modules of the suite enabled with their default
  configuration.
- Magento Open Source 2.4.9 and Mage-OS 4.2.0 for the automated gates; the
  manual review and the screen reader pass on Magento Open Source 2.4.9.
- Four store views (English, Italian, German, French) for the automated
  gates. The manual review of the surfaces added in this version read the
  English store view only.
- A guest and a signed-in customer.
- 1366 x 900 and 390 x 844 CSS px; 320 CSS px and a 1280 px window at 200%
  zoom for reflow; a phone held sideways; the WCAG text spacing values;
  forced colors and reduced motion (emulated).

### Outside the scope

| Not covered | Reason |
|---|---|
| A child theme, changed design tokens | The claim is about the markup, the styles and the colors that ship. The [checklist](#what-a-store-and-a-child-theme-must-keep-true) below names what to check again. |
| Store content: CMS pages and blocks, PageBuilder content, product descriptions, image texts, videos | Written by the merchant. The theme renders it; it cannot give it headings, alternative texts or captions. |
| Third-party extensions | Their markup is not Hyperion's. |
| The admin panel | Magento's own interface, not changed by Hyperion. |
| Transactional emails | Not web pages. The layout tables and the language of the emails were checked in a reduced pass that is not part of this claim. |
| Right-to-left layouts | No right-to-left locale ships with the suite. |
| Safari and other WebKit browsers; Firefox beyond the targeted keyboard checks | Not evaluated. |
| JAWS, VoiceOver, Narrator | Not evaluated. |
| Adobe Payment Services | Not evaluated. |

### Third-party content

This is a statement of partial conformance in the sense of section 5.4 of
the guidelines: the parts below are not under Hyperion's control. Each was
evaluated up to its frame or window (the title of the frame, the label and
the group around it, the order in which the keyboard enters and leaves it,
the message Hyperion shows when it fails), not inside it.

| Content | Where it shows | Its vendor's accessibility information |
|---|---|---|
| Braintree hosted fields (card number, expiry date, security code), the Braintree PayPal, Venmo, Google Pay, ACH and local payment method windows | Checkout, cart, product page, stored payment methods | PayPal, which runs Braintree: <https://www.paypal.com/us/webapps/mpp/accessibility> |
| PayPal buttons, the PayPal window, the Pay Later message | Checkout, cart, mini-cart, product page | <https://www.paypal.com/us/webapps/mpp/accessibility> |
| Google Pay button and payment sheet | Checkout, cart, product page | <https://accessibility.google/> |
| The 3D Secure window of the card issuer | Checkout, stored payment methods | None known: the content comes from the shopper's bank |
| Google reCAPTCHA (the badge and, when Google decides to show one, the challenge) | Forms the merchant protects | <https://support.google.com/recaptcha/answer/6175971> |
| Video players (YouTube, Vimeo) of product videos and PageBuilder videos | Product page, CMS content | Not evaluated; the video and its captions are the merchant's |
| Browser dialogs (file chooser, the passkey prompt) | Returns, passkeys | Part of the browser |

Known inside third-party content, without a fix on Hyperion's side: the
PayPal library adds two frames without a title inside the express button
boxes (they cannot take the focus); the reCAPTCHA badge can cover part of a
control that has the focus; the checkbox variant of reCAPTCHA (v2 "I am not
a robot") was not evaluated.

## How it was evaluated

Four kinds of evidence, none of which is enough alone:

1. **A static gate**, `pnpm lint:a11y`: reads every template, component and
   class that prints storefront markup and fails on the patterns that are
   known to break a criterion in this code base (a field boundary with too
   little contrast, text on its own tint, a live region created together
   with its text, a missing `autocomplete` token, a focus ring that cannot
   be seen on a filled button, an image without `alt`, a name written as a
   literal word). It proves the absence of those patterns, nothing more.
2. **Three browser scripts** against a running store:
   `pw-a11y.mjs` runs every axe-core rule tagged WCAG 2.0, 2.1 or 2.2 Level
   A or AA on the pages and states of the scope, at both sizes, in four
   store views, in forced colors and with reduced motion; `pw-keyboard.mjs`
   walks the purchase path and the account with real key presses and
   asserts where the focus is, that it shows with 3:1 contrast and that it
   is not covered; `pw-reflow.mjs` checks sideways scrolling and cut off
   text at 320 px, at 200% zoom, sideways on a phone and with the text
   spacing values. Automated rules find a part of the failures of a part
   of the criteria: a green run is necessary, not sufficient.
3. **A manual review** of every criterion on every group of surfaces
   (2026-12-03 for the surfaces that existed then, 2026-12-16 for what the
   two versions since added or changed), from the source, the
   accessibility tree, screenshots and purpose-written probes. A criterion
   no gate can judge (sensory characteristics, images of text, consistent
   navigation, error prevention) rests on this review alone; the
   [report](./accessibility-conformance-report.md) says so per row.
4. **A screen reader pass** by a person: 49 scripted steps with NVDA and
   Chrome on Windows (browsing, a guest order, a customer order) on
   2026-12-20, and again on 2026-12-21 for the steps that had failed; 10
   scripted steps with TalkBack and Chrome on an Android phone (the menu and
   the filter drawer, the checkout and a guest order) on 2026-12-22. Every
   step passes.

The unit tests add the contrast of every token pair in use
(`color-contrast.test.js`) and the behavior of the announcements, the focus
handling and the error messages of the components.

### Repeat it

From `frontend/` of the repository, against a store with the sample data
(the options are in [Development](./development.md#accessibility)):

```bash
pnpm lint:a11y
node e2e/pw-a11y.mjs https://your-store.example/
node e2e/pw-keyboard.mjs https://your-store.example/
node e2e/pw-reflow.mjs https://your-store.example/
```

## What a store and a child theme must keep true

The claim holds for what ships. These are the points where a store can
lose it:

- **Colors.** After changing a color token, run the contrast test
  (`npx vitest run src/js/lib/__tests__/color-contrast.test.js` in
  `frontend/packages/theme-default`, or the same pairs on your palette, see
  [Design tokens](./tokens.md)): text needs 4.5:1, large text, field
  boundaries, icons and focus indicators 3:1. A dark palette needs its own
  check.
- **Focus.** Do not remove or restyle away the focus ring
  (`focus-visible:ring-*`). A filled control needs a gap between its fill
  and the ring.
- **Images.** Give every product, category and content image a text that
  says what it shows (the image label in the admin); leave it empty only for
  decoration.
- **Headings and content.** CMS and PageBuilder content starts under the
  page's `h1`: use `h2` and lower, in order. Text on a tinted row needs a
  color with 4.5:1. A link text says where it leads.
- **Video.** Captions (and an audio description where the picture carries
  information) for every product and content video; no sound that starts by
  itself.
- **Fields you add** (a checkout field, a form in a block): a visible label
  bound to the field, the `autocomplete` token when the field asks for the
  person's own data, an error message in text that names the field.
- **reCAPTCHA and CAPTCHA.** Use an invisible reCAPTCHA type. The image
  CAPTCHA of Magento (Stores > Configuration > Customers > Customer
  Configuration > CAPTCHA) asks the shopper to copy distorted characters,
  which fails success criterion 3.3.8: leave it off.
- **Session lifetime.** A store that must meet 2.2.1 sets the cookie
  lifetime above 20 hours ([Known gaps](#known-gaps)).
- **Templates and components you override** keep the contracts in
  [Child themes](./child-themes.md#markup-contracts-the-parent-javascript-relies-on):
  the live regions, the names of icon-only controls, the table roles of the
  order lists. Run `pnpm lint:a11y` and the three scripts on the child
  theme.
- **A third-party checkout or payment extension** is checked with
  `pw-keyboard.mjs` on the store: every step reachable and visible with the
  keyboard, the focus back where it was after a dialog.

## Known gaps

Known on 2026-12-22. The same items are in
[Known limitations](./known-limitations.md#accessibility).

| Success criterion | Where | Effect on the user | Workaround | Fix |
|---|---|---|---|---|
| 2.2.1 Timing Adjustable (A) | Checkout, signed-in customer | The session ends after the store's cookie lifetime without activity (one hour by default). Nothing warns beforehand and nothing extends it from the page. Afterwards a dialog says so, keeps what was typed in that tab and offers "Sign in again". | The merchant sets the cookie lifetime above 72000 seconds and a server session lifetime at least as long (the criterion exempts a limit longer than 20 hours): [Known limitations](./known-limitations.md#checkout-and-cart-behavior-to-know). | No release assigned yet |
| 2.2.1 Timing Adjustable (A), 3.3.1 Error Identification (A) | Product page: a required group of checkboxes (custom options of the checkbox type, checkbox and multiple select options of a bundle, the links of a downloadable product) | Add to Cart with none of the boxes chosen is answered by a message that closes after 8 seconds (it waits while the pointer or the focus is on it) and does not name the group. The message is announced to a screen reader; nothing stays on the page. | The required group carries the asterisk of a required field. Required text, select and radio options and grouped quantities are checked in the page, with a message next to the field. | No release assigned yet |
| 3.3.8 Accessible Authentication (Minimum) (AA) | Sign in, registration and password reset when the merchant turns on Magento's image CAPTCHA (off by default) | The shopper must copy distorted characters to sign in. | The merchant leaves the image CAPTCHA off and uses an invisible reCAPTCHA type. "Reload" gives another image. On Mage-OS 4 "Sign in with Passkey" needs no CAPTCHA. | None planned: the option is Magento's |

Not verified, so not counted as met: a customer session that ends while a
PayPal or Google Pay window is open (2.2.1).

Not failures of a criterion, but a user notices them:

- The short "Loading..." lines of the payment forms are usually not spoken
  by a screen reader, because the form replaces them at once; the form and
  its errors are announced.
- After a card or a PayPal account is added to the stored payment methods,
  and after a comment on a return request, the page reloads and shows the
  result without a spoken confirmation.
- A filtered or a second page of a listing keeps the title of the category;
  the documents of an order share the title of the order; the success page
  has Magento's title "Success Page".
- A link that opens a new tab does not say so.
- In the checkout, "Have a promo code?", "Add gift options" and "Add New
  Address" are replaced by what they open: the next press of Tab continues
  inside it.
- With NVDA in browse mode the arrow keys on the large product image belong
  to the screen reader: the image buttons next to it change the image.
- With TalkBack, Chrome reads its own page loading bar ("0 percent") when a
  link opens a page, on any site. After Place Order in a guest checkout
  TalkBack also says "Selection cleared" between "Processing your order…"
  and the confirmation page.
- Three more are described in [Known limitations](./known-limitations.md#other-notes):
  the colors of PageBuilder content, content tables as a tab stop, and a
  left rail that shows on a phone.

## Reporting a problem

Open an issue with the
[accessibility form](https://github.com/magentofullstackdev/hyperion/issues/new?template=accessibility.yml):
the page, the assistive technology and the browser with their versions,
what happened and what you expected. The issue gets the label
`accessibility`.
