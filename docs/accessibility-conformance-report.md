# Accessibility conformance report

Hyperion 0.9.0-beta.10 against the Web Content Accessibility Guidelines 2.2,
Level A and Level AA. Report date: 2026-12-22. Verdict of the whole:
**partially conforms** ([Accessibility](./accessibility.md) has the claim,
its scope, the configuration that was evaluated and what is outside).

This is a conformance report in the structure of the WCAG edition of the
Voluntary Product Accessibility Template. It is not published on that
template, whose name and form belong to the Information Technology Industry
Council.

## How to read it

- **Supports:** the criterion is met on every surface of the scope, by the
  evidence named in the row.
- **Partially Supports:** some surface does not meet the criterion; the row
  says which.
- **Does Not Support:** most of the scope does not meet the criterion.
- **Not Applicable:** the product has nothing the criterion is about; the
  row says why.

The evidence in a row is one or more of: a script of `frontend/e2e/` or a
gate of the workspace, described in [Development](./development.md#accessibility);
a unit test; the manual review of every surface by criterion, with its
dates; the screen reader pass with NVDA 2026.3 and Chrome 159 on Windows 11.
"Known" introduces something a user can notice that does not fail the
criterion. Third-party content (payment frames and windows, reCAPTCHA, video
players) was evaluated up to its frame only.

"Screen reader pass" in a row is the pass with NVDA on the dates it names.
The pass on a phone (TalkBack 17.2 with Chrome 159 on Android 17, 10 steps
on 2026-12-22: the menu and the filter drawer, the checkout and a guest
order, every step passes) repeats on a phone what those rows rest on and is
not cited in a row of its own.

46 criteria are supported, 3 partially, 6 are not applicable, none is unsupported.

## Level A

| Success criterion | Verdict | Remarks and evidence |
|---|---|---|
| 1.1.1 Non-text Content | Supports | `pw-a11y.mjs` (axe-core: `image-alt`, `button-name`, `link-name`, `svg-img-alt`, at both sizes and in four store views); `pnpm lint:a11y` (an image without `alt`, a name written as a literal word); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. The text of a product or content image is the one the merchant gave it. Inside the payment frames and windows and the reCAPTCHA frame: third party, not evaluated. |
| 1.2.1 Audio-only and Video-only (Prerecorded) | Not Applicable | The theme and the modules ship no audio and no video. Product and PageBuilder videos are the merchant's content in a third-party player, which was not evaluated. Manual review, 2026-12-03 and 2026-12-16. |
| 1.2.2 Captions (Prerecorded) | Not Applicable | The theme and the modules ship no audio and no video. Product and PageBuilder videos are the merchant's content in a third-party player, which was not evaluated. Manual review, 2026-12-03 and 2026-12-16. |
| 1.2.3 Audio Description or Media Alternative (Prerecorded) | Not Applicable | The theme and the modules ship no audio and no video. Product and PageBuilder videos are the merchant's content in a third-party player, which was not evaluated. Manual review, 2026-12-03 and 2026-12-16. |
| 1.3.1 Info and Relationships | Supports | `pw-a11y.mjs` (headings, lists, tables, form labels, landmarks, groups); `pnpm lint:a11y`; manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21 (headings, the order tables, the groups of shipping and payment methods, required fields). |
| 1.3.2 Meaningful Sequence | Supports | `pw-keyboard.mjs` (the Tab walk of every page type follows the reading order at both sizes); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. One documented limit: below 768 px a left rail that stays in the page is read before the main column it is drawn under. |
| 1.3.3 Sensory Characteristics | Supports | No gate can judge this criterion. Manual review, 2026-12-03 and 2026-12-16: no instruction relies on shape, color, size or position alone. |
| 1.4.1 Use of Color | Supports | Manual review, 2026-12-03 and 2026-12-16 (selected swatches and filters, error fields, links inside text, sale prices, stock state, the active section of the checkout); the `forced-colors` part of `pw-a11y.mjs`. |
| 1.4.2 Audio Control | Supports | Manual review, 2026-12-03 and 2026-12-16: no sound starts by itself; the background videos of PageBuilder content play muted. |
| 2.1.1 Keyboard | Supports | `pw-keyboard.mjs` (the purchase path and the account with real key presses, guest and customer, both sizes); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21; targeted checks in Firefox. Inside the payment frames and windows and the reCAPTCHA frame: third party, not evaluated. |
| 2.1.2 No Keyboard Trap | Supports | `pw-keyboard.mjs` (part `drawers`: a drawer or dialog takes the focus, keeps it on Tab and Shift+Tab, and Escape gives it back to its trigger); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. The 3D Secure window of the card issuer: no trap observed, its inside not evaluated. |
| 2.1.4 Character Key Shortcuts | Supports | No gate can judge this criterion. Manual review, 2026-12-03 and 2026-12-16 (the key handlers in the source): the only shortcuts are Ctrl or Cmd with K and Escape; arrow keys act only inside the focused widget. |
| 2.2.1 Timing Adjustable | Partially Supports | Notifications: a success message closes after 3.5 seconds and an error after 8, both wait while the pointer or the focus is on them, and both are announced (manual review, 2026-12-03 and 2026-12-16). **Not met:** a signed-in session that ends in the checkout is not announced beforehand and cannot be extended from the page (documented, with the setting that takes a store out of the limit); a refused Add to Cart on a required group of checkboxes is told only by the 8 second message. **Not verified:** a session that ends while a PayPal or Google Pay window is open. See [Known gaps](./accessibility.md#known-gaps). |
| 2.2.2 Pause, Stop, Hide | Supports | Unit tests of the carousel (autoplay has a pause control and stops with reduced motion) and of the video renderer; the `reduced-motion` part of `pw-a11y.mjs`; manual review, 2026-12-03 and 2026-12-16. |
| 2.3.1 Three Flashes or Below Threshold | Supports | No gate can judge this criterion; no flash analysis tool was run. Manual review, 2026-12-03 and 2026-12-16: motion is limited to transitions of 80 to 600 ms, spinners and skeleton pulses. |
| 2.4.1 Bypass Blocks | Supports | `pw-keyboard.mjs` (part `skip-link`: the skip link is the first stop and moves the focus to the main content; from 768 px a second link skips the filters); `pw-a11y.mjs` (`bypass`, landmark rules); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. |
| 2.4.2 Page Titled | Supports | `pw-a11y.mjs` (`document-title`); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. Known: a filtered or a later page of a listing keeps the title of the category, the documents of an order share its title, and the success page has the platform's title "Success Page". |
| 2.4.3 Focus Order | Supports | `pw-keyboard.mjs` (Tab walks, the focus after every cart action, filter, dialog and checkout step); unit tests of the focus kept across a fragment swap; manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. Known: three checkout buttons ("Have a promo code?", "Add gift options", "Add New Address") are replaced by what they open and the next Tab continues inside it; the left rail limit of 1.3.2. |
| 2.4.4 Link Purpose (In Context) | Supports | `pw-a11y.mjs` (`link-name`); `pw-persistent.mjs` (the "Not you?" link sits in the paragraph of the greeting it belongs to); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. The remove link of an active filter is named by the filter and carries its action in the `title`. |
| 2.5.1 Pointer Gestures | Supports | Manual review, 2026-12-03 and 2026-12-16: the gallery, the lightbox and the carousels have a button for every swipe; no path-based or multipoint gesture is needed. |
| 2.5.2 Pointer Cancellation | Supports | No gate can judge this criterion. Manual review, 2026-12-03 and 2026-12-16 (the pointer handlers in the source): actions complete on the up event or on click. |
| 2.5.3 Label in Name | Supports | `pnpm lint:a11y` (a hidden part of a name glued to the visible word or set from a script); manual review, 2026-12-03 and 2026-12-16 (the name of every control that shows a word starts with or contains that word, the icon-only controls and their labels included). |
| 2.5.4 Motion Actuation | Not Applicable | No function is operated by moving the device or by a gesture toward it (manual review, 2026-12-03 and 2026-12-16: no motion or orientation handler in the source). |
| 3.1.1 Language of Page | Supports | `pw-a11y.mjs` (`html-has-lang`, `html-lang-valid`, in four store views); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21 (the Italian store view is read in Italian). |
| 3.2.1 On Focus | Supports | `pw-keyboard.mjs` (no stop of a Tab walk changes the page or opens a dialog by taking the focus); manual review, 2026-12-03 and 2026-12-16. |
| 3.2.2 On Input | Supports | Manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. Changing a sort order, a filter or a quantity updates a part of the page that the control names; a store or currency choice is a link or a button. Known: a link that opens a new tab does not say so. |
| 3.2.6 Consistent Help | Supports | No gate can judge this criterion. Manual review, 2026-12-03 and 2026-12-16: the help links of the footer are in the same order on every page type, the checkout included. |
| 3.3.1 Error Identification | Partially Supports | `pw-keyboard.mjs` (parts `custom-option` and both checkouts: a refused field takes the focus and has its message next to it); unit tests of the checkout error messages; manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. **Not met:** on a product with a required group of checkboxes the message of a refused Add to Cart does not name the group. See [Known gaps](./accessibility.md#known-gaps). |
| 3.3.2 Labels or Instructions | Supports | `pw-a11y.mjs` (`label`, `select-name`); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. The quantity field of a cart line sits between its minus and plus buttons and the coupon field under its "Apply Discount Code" heading, both named for assistive technology without a visible label of their own. |
| 3.3.7 Redundant Entry | Supports | Manual review, 2026-12-03 and 2026-12-16; `pw-checkout-login.mjs` (what was typed in the checkout survives a sign-in). The billing address is "same as shipping" by default. |
| 4.1.2 Name, Role, Value | Supports | `pw-a11y.mjs` (the ARIA rules, `button-name`, `select-name`, `aria-allowed-attr`, `aria-required-children`, also in open shadow roots); `pnpm lint:a11y`; manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. Inside the payment frames and windows and the reCAPTCHA frame: third party, not evaluated. The PayPal library adds two frames without a title that cannot take the focus. |

## Level AA

| Success criterion | Verdict | Remarks and evidence |
|---|---|---|
| 1.2.4 Captions (Live) | Not Applicable | The theme and the modules ship no audio and no video. Product and PageBuilder videos are the merchant's content in a third-party player, which was not evaluated. Manual review, 2026-12-03 and 2026-12-16. |
| 1.2.5 Audio Description (Prerecorded) | Not Applicable | The theme and the modules ship no audio and no video. Product and PageBuilder videos are the merchant's content in a third-party player, which was not evaluated. Manual review, 2026-12-03 and 2026-12-16. |
| 1.3.4 Orientation | Supports | `pw-reflow.mjs` (mode `landscape`: a phone held sideways); manual review, 2026-12-03 and 2026-12-16: nothing locks the orientation. |
| 1.3.5 Identify Input Purpose | Supports | `pnpm lint:a11y` (a password field without its token, a sign-in field with `autocomplete="off"`); `pw-keyboard.mjs` (the From field of a gift message); manual review, 2026-12-03 and 2026-12-16 (the address, account and checkout forms). |
| 1.4.3 Contrast (Minimum) | Supports | Unit test `color-contrast.test.js` (every pair of tokens in use: 4.5:1 for text, 3:1 for large text); `pw-a11y.mjs` (`color-contrast`, also in forced colors); `pnpm lint:a11y` (text on its own tint); manual review, 2026-12-03 and 2026-12-16. The colors of PageBuilder content are the editor's. |
| 1.4.4 Resize Text | Supports | `pw-reflow.mjs` (mode `200%`: a 1280 px window zoomed to 200%); manual review, 2026-12-03 and 2026-12-16. |
| 1.4.5 Images of Text | Supports | No gate can judge this criterion. Manual review, 2026-12-03 and 2026-12-16: the theme ships no image of text; the wordmark is text and the payment marks are logos. |
| 1.4.10 Reflow | Supports | `pw-reflow.mjs` (mode `320`: no sideways scrolling of the page and no cut off control at 320 CSS px, the open drawers included; a data table or a carousel scrolls inside its own region); manual review, 2026-12-03 and 2026-12-16. |
| 1.4.11 Non-text Contrast | Supports | Unit test `color-contrast.test.js` (field boundaries, icons and focus indicators at 3:1); `pnpm lint:a11y` (a field boundary with the divider color); `pw-keyboard.mjs` (every focus indicator measured at 3:1 against both sides); the `forced-colors` part of `pw-a11y.mjs`; manual review, 2026-12-03 and 2026-12-16. Known: in a forced colors theme (emulated) the filled buttons of the checkout have no edge of their own; their text and their focus outline stay. |
| 1.4.12 Text Spacing | Supports | `pw-reflow.mjs` (modes `spacing` and `spacing-phone`: the WCAG text spacing values, also inside open shadow roots); manual review, 2026-12-03 and 2026-12-16. Two labels end in an ellipsis with those values (the review link of a product tile, "My Downloadable Products" in the account navigation); the page each leads to shows the text. |
| 1.4.13 Content on Hover or Focus | Supports | `pw-keyboard.mjs` (the menu panels and the labels of icon-only controls: shown on hover and on focus, they stay while pointed at and Escape closes them); manual review, 2026-12-03 and 2026-12-16. |
| 2.4.5 Multiple Ways | Supports | No gate can judge this criterion. Manual review, 2026-12-03 and 2026-12-16: the menu, the search, the breadcrumbs and the footer links reach the pages; the steps of the checkout are a process. |
| 2.4.6 Headings and Labels | Supports | No gate can judge this criterion (`heading-order` and `empty-heading` of axe-core only help). Manual review, 2026-12-03 and 2026-12-16. |
| 2.4.7 Focus Visible | Supports | `pw-keyboard.mjs` (part `walk`: every stop shows an indicator with 3:1 against what it touches on both sides, not cut by a box that clips); `pnpm lint:a11y` (a filled control whose focus ring has no gap); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. Inside the PayPal button frames and the reCAPTCHA frame: third party. |
| 2.4.11 Focus Not Obscured (Minimum) | Supports | `pw-keyboard.mjs` (part `walk`: no stop is covered by the sticky header, a drawer or the cookie notice); manual review, 2026-12-03 and 2026-12-16. The reCAPTCHA badge can cover part of a focused control (third party). |
| 2.5.7 Dragging Movements | Supports | Manual review, 2026-12-03 and 2026-12-16: the gallery, the lightbox and the carousels have buttons; no control needs a dragging movement. |
| 2.5.8 Target Size (Minimum) | Supports | `pw-a11y.mjs` (`target-size` and part `targets`: no control of a listing, a product page, the cart or the mini-cart under 24 x 24 CSS px without spacing, on a phone); `pw-keyboard.mjs` (every Tab stop); manual review, 2026-12-03 and 2026-12-16. |
| 3.1.2 Language of Parts | Supports | `pw-a11y.mjs` (`valid-lang`); manual review, 2026-12-03 and 2026-12-16 (the store switcher names each language in that language with its `lang`; the English store view only for the surfaces of this version). The titles of payment methods come from the store configuration, and the language inside the PayPal message is PayPal's. |
| 3.2.3 Consistent Navigation | Supports | No gate can judge this criterion. Manual review, 2026-12-03 and 2026-12-16: the header, the menu and the footer are in the same order on every page type. |
| 3.2.4 Consistent Identification | Supports | No gate can judge this criterion. Manual review, 2026-12-03 and 2026-12-16; the translation catalogs are validated for the same key in every locale. |
| 3.3.3 Error Suggestion | Supports | Unit tests of the error messages (each says what is expected: a format, a required choice); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21. Known: when reCAPTCHA cannot give a token the message says to contact the store owner, which is the platform's text. |
| 3.3.4 Error Prevention (Legal, Financial, Data) | Supports | No gate can judge this criterion. Manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21: the order is reviewed in the summary before Place Order, every step can be changed, and removing a cart line or an address asks first. |
| 3.3.8 Accessible Authentication (Minimum) | Partially Supports | Manual review, 2026-12-03 and 2026-12-16; `pw-captcha.mjs`. Signing in needs an email and a password that a password manager can fill (paste is allowed, the fields carry their `autocomplete` tokens); on Mage-OS 4 a passkey can be used. **Not met when the merchant turns on the platform's image CAPTCHA** (off by default): the shopper must copy distorted characters. reCAPTCHA is third party; its checkbox variant was not evaluated. See [Known gaps](./accessibility.md#known-gaps). |
| 4.1.3 Status Messages | Supports | Unit tests of the announcement regions (the region exists before its text, a repeated message is spoken again); `pnpm lint:a11y` (a live region created together with its text, a live region replaced by a swap); `pw-keyboard.mjs` (part `add-to-cart`: the polite region holds the message once and the focus stays on the button); manual review, 2026-12-03 and 2026-12-16; screen reader pass, 2026-12-20 and 2026-12-21 (cart, coupon, filters, checkout errors, the order in progress). Known: the short loading lines of the payment forms are replaced at once and usually not spoken. |

4.1.1 Parsing is obsolete and removed in version 2.2: not evaluated.
