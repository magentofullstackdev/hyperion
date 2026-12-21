// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, html, css, nothing } from 'lit';
import { announce } from '../lib/announce.js';
import { deepActiveElement, restoreLostFocus } from '../lib/focus-trap.js';

// What the element an htmx swap is replacing (alone or with the cart section
// around it) hands to the element the answer brings, noted at
// `htmx:beforeSwap` and taken when the new element connects during the same
// swap: `{ xhr, own, control, scroll }`, plus, after an answer that is not the
// coupon form's own, `open`, `typed`, `selection` and `pending`. An answer
// that inserts no coupon form drops it when its request ends.
let handoff = null;

const handoffDocuments = new WeakSet();

const dropHandoff = (xhr) => {
    if (handoff && handoff.xhr === xhr) handoff = null;
};

// A focus the keyboard gave (an engine without the selector counts as no).
const isKeyboardFocus = (element) => {
    try {
        return element.matches(':focus-visible');
    } catch {
        return false;
    }
};

// A request sent from inside a coupon form element: its answer is the coupon
// form's own (apply, cancel, a refused code).
const isCouponRequest = (element) => !!element?.closest?.('hyperion-coupon-form');

const FIELD = 'form[data-hyperion-coupon-form] input[name="coupon_code"]';
const SUBMIT = 'form[data-hyperion-coupon-form] button[type="submit"]';

// Scrolls the window so that the top of `element` is `top` px below the top
// of the viewport again. An instant correction, not a gesture: no animation.
const keepViewportTop = (element, top) => {
    const view = element.ownerDocument.defaultView;
    const shift = element.getBoundingClientRect().top - top;
    if (view && typeof view.scrollBy === 'function' && Math.abs(shift) >= 1) {
        view.scrollBy({ top: shift, left: 0, behavior: 'instant' });
    }
};

// Brings `element` into the viewport when it is not entirely inside it, the
// way a focus that may scroll would (no move otherwise).
const revealInViewport = (element) => {
    const view = element.ownerDocument.defaultView;
    const box = element.getBoundingClientRect();
    if (!view || (box.top >= 0 && box.bottom <= view.innerHeight)) return;
    if (typeof element.scrollIntoView === 'function') {
        element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
};

/**
 * The discount code form of the Shopping Cart page. It owns:
 *
 *   - the expand/collapse state of the "Apply Discount Code" section;
 *   - the state of a refused code (see below);
 *   - the busy state of the submit button (htmx:beforeRequest -> busy,
 *     htmx:afterRequest -> idle): `aria-busy` and `aria-disabled`, never the
 *     native `disabled`, so the button keeps the keyboard focus while its
 *     request runs; a submit while busy is swallowed;
 *   - the Apply <-> Cancel toggle of the button copy depending on whether
 *     a coupon is currently applied.
 *
 * HTTP side-effects are delegated to HTMX attributes on the internal
 * <form>. The form POSTs to Magento's native `checkout/cart/couponPost`
 * route, which is intercepted by `HyperionCore\Plugin\Checkout\
 * Controller\Cart\CouponPostPlugin` -- that plugin returns the fresh
 * component markup (swapped via hx-target) plus OOB swaps of
 * `#hyperion-cart-totals` and `#hyperion-notification`.
 *
 * The component renders in Light DOM so the phtml shell stays server-
 * renderable and HTMX can reach the form target by id without piercing
 * Shadow DOM boundaries. That also means Tailwind utility classes on
 * the template resolve against the page's main stylesheet.
 *
 * A refused code. The answer to a failed apply request is a fresh shell
 * with `attempted-code` (the code that was sent) and `error-message` (why
 * it was refused). The form then renders open with the code in the field,
 * `aria-invalid="true"`, the message under the field (linked through
 * `aria-describedby`) and the focus on the field, so the shopper corrects
 * the code where it was typed. The error state ends at the first edit of
 * the field. The toast of the same answer is not touched.
 *
 * An empty code is not sent: the submit is stopped before HTMX sees it,
 * the field is marked invalid and keeps the focus, and `required-label`
 * shows in the message line until the next edit; the same sentence is
 * announced through the page's assertive region (`lib/announce.js`).
 *
 * The message line under the field is always rendered, empty without a
 * message. It is not a live region: the refusal of an answer arrives with a
 * fresh form and is announced once by the answer's toast, and the line is
 * tied to the field through `aria-describedby`. The open form reserves its
 * height (two text-sm lines on a
 * phone, where core's refusal with a typical code wraps, one line from
 * `sm`), so a message that arrives with an answer, or goes at the first
 * edit, moves nothing around the form. Hidden with the closed disclosure,
 * it costs the closed form nothing.
 *
 * Server rendered skeleton. The phtml shell carries a
 * `[data-hyperion-coupon-skeleton]` section: the markup this element
 * renders, in the state the server knows (closed, applied coupon, refused
 * code), as a working plain form. It gives the element its final geometry
 * before the chunk arrives, so the upgrade moves nothing. At the upgrade
 * the element takes over what the shopper did in it meanwhile (the
 * disclosure opened, a code typed, the focus in the field) and removes it
 * before its first render.
 *
 * The focus across a swap. The answer to the form's own request replaces
 * the element, and a cart answer replaces the section around it: the control
 * that had the focus leaves with the old element. At `htmx:beforeSwap` the
 * old element notes which kind of control had it (the disclosure toggle or
 * a control of the form; with the focus already lost, the form that sent the
 * request) and whether the keyboard gave it; the new element takes the note
 * with what it carries over from its skeleton and, at the settle of that
 * answer, gives the focus to the matching control of its new state: Cancel
 * Coupon after an accepted code; after a cancel, the field of the open form
 * when the keyboard gave the focus, else Apply Discount (a scripted focus on
 * a text field opens a phone's on-screen keyboard); else the disclosure
 * toggle. Only while the focus is lost (a shopper who moved on keeps it), and
 * the page scrolls to it only after a keyboard focus. The move runs in the
 * capture phase of the settle, before the cart section's own focus logic.
 *
 * Across a cart answer. Every answer of the cart page that is not the coupon
 * form's own (a quantity change, a removed line, an estimate, a gift message)
 * replaces the section around the element, and the server prints the form
 * closed and empty. The request that caused the swap tells the two apart: a
 * request sent from inside the element is the form's own answer and shows
 * what the server says; any other answer is a takeover, and the new element
 * continues the old one: the open disclosure, the typed code, the caret, the
 * focus when it was inside the element (the same control, at the settle, the
 * page scrolled only after a keyboard focus) and the busy state of a submit
 * still in flight. An applied coupon has nothing typed: the server state
 * wins, only the focus is kept.
 *
 * The viewport across a takeover. htmx inserts the answer before the section
 * it replaces and removes the old one afterwards; a layout in between lets
 * the browser's scroll anchoring follow the focused text field, which the
 * old section carries down by the height of the new one, and the page jumps
 * there. The old element notes where the focused control sat in the
 * viewport at `htmx:beforeSwap`; the new element puts its matching control
 * back there at its first render,
 * before the browser paints, and again after the focus moved at the settle.
 * The focus itself moves without scrolling. The page then only moves by what
 * really changed above the control, and a keyboard focus that would end
 * outside the viewport is brought into it.
 *
 * An answer that lands after the section was replaced. htmx resolves the
 * target when the request is sent: when a cart answer replaced the section
 * while the form's own request ran, the answer would be swapped into the
 * element that left the document, while its out of band parts (totals,
 * toast, status line) land in the page. The element that left the document
 * hears the `htmx:beforeSwap` of its answer (a listener on the element
 * itself, kept while it is disconnected) and retargets the swap to the live
 * element of the same id, which then goes the way of an own answer. Without
 * a live element (the cart became empty) nothing is swapped. The end of that
 * request also ends the busy state the live element took over.
 *
 * Server rendered children. The skeleton's `[data-coupon-extra-slot]` holds
 * the HTML of the block's children: the image CAPTCHA of the coupon form
 * (`<hyperion-captcha>` with the `captcha[sales_rule_coupon_request]`
 * field) and, from core's `Magento_ReCaptchaCheckoutSalesRule`, the
 * `coupon_code` reCAPTCHA (`<hyperion-recaptcha>` with its hidden
 * `g-recaptcha-response` input and the v3 legal notice). The nodes are
 * captured in `connectedCallback` and, once the form exists, moved into
 * `[data-coupon-extra-slot]` INSIDE the rendered `<form>`:
 * `<hyperion-recaptcha>` gates the submit of its closest form, so the token
 * is minted before HTMX sends the request and the hidden input travels with
 * the form body. The HTMX answer is a fresh shell with the skeleton and the
 * children again, so a swap repeats the same path on the new element.
 *
 * The `remove` flag is sent ONLY in cancel mode: core's coupon reCAPTCHA
 * observer skips the validation whenever the parameter is present, even
 * as `remove=0`, so an apply request must not carry it.
 *
 * Light DOM contract: the template prints the element with its skeleton
 * section (`[data-hyperion-coupon-skeleton]`) and the server rendered
 * children in `[data-coupon-extra-slot]`; the element replaces the skeleton
 * with its own form, `form[data-hyperion-coupon-form]`. The element keeps the
 * id `hyperion-coupon-form`: the answers target it.
 *
 * @summary Discount code form of the cart page.
 *
 * @attr applied-coupon - The applied coupon code; when not empty the form renders in cancel mode, with a read-only input and a "Cancel Coupon" button.
 * @attr expanded - Boolean; renders the form open. The answer to the form's own request (apply or cancel) sets it, so the form just used does not collapse.
 * @attr action-url - URL of the `checkout/cart/couponPost` action (store scoped).
 * @attr form-key - Magento form key of the request.
 * @attr attempted-code - The refused code, shown in the field; ignored while a coupon is applied.
 * @attr error-message - Why the code was refused, shown under the field; ignored while a coupon is applied.
 * @attr heading-label - Text of the disclosure toggle (default "Apply Discount Code").
 * @attr placeholder-label - Placeholder of the field (default "Enter discount code").
 * @attr apply-label - Text of the submit button in apply mode (default "Apply Discount").
 * @attr cancel-label - Text of the submit button in cancel mode (default "Cancel Coupon").
 * @attr input-label - Label of the field (default "Discount code").
 * @attr required-label - Message of an empty submit (default "This is a required field.").
 *
 * @example
 * <hyperion-coupon-form id="hyperion-coupon-form" class="block"
 *     applied-coupon="" action-url="/checkout/cart/couponPost/" form-key="..."
 *     heading-label="Apply Discount Code" apply-label="Apply Discount" cancel-label="Cancel Coupon">
 *     <section data-hyperion-coupon-skeleton>
 *         <form method="post" action="/checkout/cart/couponPost/">
 *             <input type="text" name="coupon_code">
 *             <button type="submit">Apply Discount</button>
 *             <div data-coupon-extra-slot></div>
 *         </form>
 *     </section>
 * </hyperion-coupon-form>
 */
export class HyperionCouponForm extends LitElement {
    static properties = {
        appliedCoupon: { type: String, attribute: 'applied-coupon' },
        expanded: { type: Boolean },
        actionUrl: { type: String, attribute: 'action-url' },
        formKey: { type: String, attribute: 'form-key' },
        attemptedCode: { type: String, attribute: 'attempted-code' },
        errorMessage: { type: String, attribute: 'error-message' },
        headingLabel: { type: String, attribute: 'heading-label' },
        placeholderLabel: { type: String, attribute: 'placeholder-label' },
        applyLabel: { type: String, attribute: 'apply-label' },
        cancelLabel: { type: String, attribute: 'cancel-label' },
        inputLabel: { type: String, attribute: 'input-label' },
        requiredLabel: { type: String, attribute: 'required-label' },
        _required: { state: true },
        _loading: { state: true },
        _edited: { state: true },
        _open: { state: true },
    };

    // Light DOM -- Tailwind utility classes on the template need to resolve
    // against the page's stylesheet, and HTMX's out-of-band swaps target
    // elements by id which can't cross a Shadow boundary.
    createRenderRoot() {
        return this;
    }

    static styles = css``; // unused; render root is light DOM.

    constructor() {
        super();
        this.appliedCoupon = '';
        this.expanded = false;
        this.actionUrl = '';
        this.formKey = '';
        this.attemptedCode = '';
        this.errorMessage = '';
        this.headingLabel = 'Apply Discount Code';
        this.placeholderLabel = 'Enter discount code';
        this.applyLabel = 'Apply Discount';
        this.cancelLabel = 'Cancel Coupon';
        this.inputLabel = 'Discount code';
        this.requiredLabel = 'This is a required field.';
        this._required = false;
        this._loading = false;
        this._edited = false;
        this._open = false;
        this._extraChildren = null;
        this._carried = null;
        this._doc = null;
        // The request of the form's own submit while it runs.
        this._pendingXhr = null;
        this._onBefore = this._onBefore.bind(this);
        this._onAfter  = this._onAfter.bind(this);
        this._onBeforeSwap = this._onBeforeSwap.bind(this);
        this._onDetachedSwap = this._onDetachedSwap.bind(this);
        this._onSettle = this._onSettle.bind(this);
        // Capture: at the form itself it runs before the submit listener HTMX
        // adds when it processes the form.
        this._onSubmit = { handleEvent: (event) => this._checkCode(event), capture: true };
        // The events of the form's own request reach the element also after a
        // cart answer took it out of the document, so these stay for its life.
        this.addEventListener('htmx:beforeRequest', this._onBefore);
        this.addEventListener('htmx:afterRequest',  this._onAfter);
        this.addEventListener('htmx:responseError', this._onAfter);
        this.addEventListener('htmx:sendError',     this._onAfter);
        this.addEventListener('htmx:beforeSwap',    this._onDetachedSwap);
    }

    connectedCallback() {
        this._captureSkeleton();
        super.connectedCallback();
        // A cart answer is swapped around this element: its events do not
        // pass through it.
        this._doc = this.ownerDocument;
        this._doc.addEventListener('htmx:beforeSwap', this._onBeforeSwap);
        if (!handoffDocuments.has(this._doc)) {
            handoffDocuments.add(this._doc);
            this._doc.addEventListener('htmx:afterRequest', (event) => dropHandoff(event.detail?.xhr));
        }
        // Capture phase: the carried focus moves before the settle listeners
        // of the document's bubble phase (the cart quantity focus of
        // lib/cart-qty.js gives a focus lost elsewhere in the cart section to
        // the edited line's field), which then find it in place.
        if (this._carried?.swap?.control) this._doc.addEventListener('htmx:afterSettle', this._onSettle, true);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._doc?.removeEventListener('htmx:beforeSwap', this._onBeforeSwap);
        this._doc?.removeEventListener('htmx:afterSettle', this._onSettle, true);
        this._doc = null;
    }

    firstUpdated() {
        this._injectChildren();
        // The form is rendered after HTMX processed the page (the component
        // chunk arrives asynchronously), so ask HTMX to read its attributes.
        // `process()` is idempotent on an already initialized node.
        const form = this.querySelector('form[data-hyperion-coupon-form]');
        if (form && window.htmx && typeof window.htmx.process === 'function') {
            window.htmx.process(form);
        }
        // A refused code, or a field the shopper was typing in before the
        // upgrade: the shopper continues in the field. The form sits below
        // the cart lines, the page must not jump to it.
        const field = form?.querySelector('input[name="coupon_code"]');
        const carried = this._carried;
        // The focus of the element this one replaced waits for the settle.
        this._carried = carried?.swap?.control ? { swap: carried.swap } : null;
        if (field && carried && carried.typed !== null && !field.readOnly) {
            field.value = carried.typed;
        }
        if (this._failedCode() !== '' || carried?.focused) {
            field?.focus({ preventScroll: true });
        }
        // A takeover: the control that will take the focus goes back to where
        // the focused one was, before the first paint of the new section.
        const swap = carried?.swap;
        if (swap && !swap.own && typeof swap.view === 'number') {
            const control = this._focusTargets(swap.control, swap.scroll)
                .map((target) => target())
                .find((element) => element?.isConnected);
            if (control) keepViewportTop(control, swap.view);
        }
    }

    /**
     * The disclosure has one source of truth, `_open`: seeded before the first
     * render from what the server says (an answer to the form's own request,
     * an applied coupon, a refused code) and from the skeleton the shopper may
     * have opened, then kept in step with the `toggle` events of the
     * `<details>`. A later change of those properties can only OPEN the form
     * (a server state that renders open); nothing but the shopper closes it.
     */
    willUpdate(changed) {
        const serverOpen = this.expanded || (this.appliedCoupon || '').trim() !== '' || this._failedCode() !== '';
        if (!this.hasUpdated) {
            this._open = this._open || serverOpen;
            return;
        }
        if (serverOpen && !this._open && (changed.has('expanded') || changed.has('appliedCoupon') || changed.has('attemptedCode'))) {
            this._open = true;
        }
    }

    _onToggle(event) {
        const details = event.currentTarget;
        if (details && this._open !== details.open) this._open = details.open;
    }

    /** The refused code to show, empty while a coupon is applied. */
    _failedCode() {
        if ((this.appliedCoupon || '').trim() !== '') return '';
        return (this.attemptedCode || '').trim();
    }

    _onCodeInput() {
        this._edited = true;
        this._required = false;
    }

    /**
     * A submit while the request runs is swallowed (the busy button stays
     * focusable), and an apply request without a code is stopped here
     * (cancel sends the applied one).
     */
    _checkCode(event) {
        if (this._loading) {
            event.preventDefault();
            event.stopImmediatePropagation();
            return;
        }
        const field = event.currentTarget?.querySelector('input[name="coupon_code"]');
        if (!field || field.readOnly || field.value.trim() !== '') return;
        event.preventDefault();
        event.stopImmediatePropagation();
        this._required = true;
        field.focus({ preventScroll: true });
        announce(this.requiredLabel, { assertive: true });
    }

    /**
     * Before a swap that replaces this element (the target is the element or
     * the section around it): note what the element of the answer takes over.
     */
    _onBeforeSwap(event) {
        const detail = event.detail ?? {};
        const target = detail.target;
        if (!target || typeof target.contains !== 'function' || !target.contains(this)) return;
        handoff = this._handoffFor(detail);
    }

    /**
     * The hand-over for the answer described by `detail`. The answer to the
     * form's own request carries only the kind of control that had the focus
     * (with the focus already lost, the form that sent the request); any other
     * answer carries the state of the element as the shopper left it, the
     * exact control of a focus inside it and where that control sat in the
     * viewport (`view`). A focus outside the element is not handed over.
     */
    _handoffFor(detail) {
        const doc = this.ownerDocument;
        const active = deepActiveElement(doc);
        const lost = !active || active === doc.body || !active.isConnected;
        const inside = !lost && this.contains(active);
        const own = isCouponRequest(detail.requestConfig?.elt);
        const field = this.querySelector(FIELD);
        let control = null;
        if (inside && active.closest('summary')) control = 'toggle';
        else if (inside && !own && active === field) control = 'field';
        else if (inside && !own && active === this.querySelector(SUBMIT)) control = 'submit';
        else if (inside || (lost && own)) control = 'form';
        const note = { xhr: detail.xhr ?? null, own, control, scroll: inside && isKeyboardFocus(active) };
        if (own) return control ? note : null;
        const editable = !!field && !field.readOnly;
        return {
            ...note,
            view: inside ? active.getBoundingClientRect().top : null,
            open: this._open,
            typed: editable ? field.value : null,
            selection: editable && control === 'field' && field.selectionStart !== null
                ? [field.selectionStart, field.selectionEnd, field.selectionDirection ?? 'none']
                : null,
            pending: this._loading ? this._pendingXhr : null,
        };
    }

    /**
     * The `htmx:beforeSwap` of the form's own answer, fired on this element
     * after a cart answer took it out of the document: the swap goes to the
     * live element of the same id, or nowhere when there is none.
     */
    _onDetachedSwap(event) {
        const detail = event.detail;
        if (this.isConnected || !detail || detail.target !== this) return;
        const live = this.id ? this.ownerDocument.getElementById(this.id) : null;
        if (live instanceof HyperionCouponForm && live !== this && live.isConnected) {
            detail.target = live;
            handoff = live._handoffFor(detail);
            return;
        }
        detail.shouldSwap = false;
        dropHandoff(detail.xhr);
    }

    /** The settle of the answer that brought this element: the focus it carries moves now. */
    _onSettle(event) {
        const swap = this._carried?.swap;
        if (!swap) {
            this._doc?.removeEventListener('htmx:afterSettle', this._onSettle, true);
            return;
        }
        const settledElement = event.target;
        if ((event.detail?.xhr ?? null) !== swap.xhr) return;
        if (!settledElement || typeof settledElement.contains !== 'function' || !settledElement.contains(this)) return;
        this._carried = null;
        this._doc?.removeEventListener('htmx:afterSettle', this._onSettle, true);
        if (!swap.control) return;
        // After a takeover the focus never scrolls: the viewport is put back below.
        const takeover = !swap.own;
        const move = () => {
            const focused = restoreLostFocus(this._focusTargets(swap.control, swap.scroll), { scroll: takeover ? false : swap.scroll });
            if (focused && swap.selection && focused === this.querySelector(FIELD) && !focused.readOnly) {
                try {
                    focused.setSelectionRange(...swap.selection);
                } catch {
                    // A field that refuses a selection keeps the caret the focus gave it.
                }
            }
            if (takeover) this._settleViewport(swap, focused);
        };
        if (this.hasUpdated) move();
        else this.updateComplete.then(move);
    }

    /**
     * The end of a takeover: the control that has the focus inside this
     * element (the one just focused, or one that already had the focus)
     * goes back to where the focused control of the old element was in the
     * viewport; a keyboard focus is then brought into the viewport when it
     * is not in it. A focus the shopper moved elsewhere leaves the page alone.
     */
    _settleViewport(swap, focused) {
        if (typeof swap.view !== 'number') return;
        const active = deepActiveElement(this.ownerDocument);
        const holder = focused ?? (active && active !== this && this.contains(active) ? active : null);
        if (!holder) return;
        keepViewportTop(holder, swap.view);
        if (swap.scroll) revealInViewport(holder);
    }

    /**
     * Where a carried focus goes in the state this element renders. A control
     * taken over from a cart answer goes back to the same control. After the
     * form's own answer, the code field of an open form takes only a keyboard
     * focus: a scripted focus on a text field opens the on-screen keyboard of
     * a phone, so any other focus goes to Apply Discount.
     */
    _focusTargets(control, keyboard = false) {
        const summary = () => this.querySelector('details > summary');
        const field = () => this.querySelector(FIELD);
        const submit = () => this.querySelector(SUBMIT);
        if (control === 'toggle') return [summary];
        if (control === 'field') return [field, submit, summary];
        if (control === 'submit') return [submit, summary];
        if ((this.appliedCoupon || '').trim() !== '') return [submit, summary];
        if (this._open) return keyboard ? [field, submit, summary] : [submit, summary];
        return [summary];
    }

    updated() {
        this._injectChildren();
    }

    _onBefore(event) {
        this._loading = true;
        this._pendingXhr = event?.detail?.xhr ?? null;
    }

    /**
     * The end of the form's own request. On an element a cart answer took
     * out of the document, the live element that took over its busy state
     * ends it too (an answer that swapped nothing leaves it in place).
     */
    _onAfter(event) {
        const xhr = event?.detail?.xhr ?? null;
        this._loading = false;
        this._pendingXhr = null;
        if (xhr === null) return;
        dropHandoff(xhr);
        if (this.isConnected) return;
        const live = this.id ? this.ownerDocument.getElementById(this.id) : null;
        if (live instanceof HyperionCouponForm && live !== this && live._pendingXhr === xhr) {
            live._loading = false;
            live._pendingXhr = null;
        }
    }

    /**
     * Before Lit's first render: take the server rendered children out of
     * the skeleton (the fragment keeps them until the form exists), read what
     * the shopper did in the skeleton form before the upgrade and remove it,
     * so a second connection (a DOM move) finds nothing to capture again. A
     * typed code that differs from the server value counts as an edit (a
     * refused code then loses its error state).
     */
    _captureSkeleton() {
        const skeleton = this.querySelector(':scope > [data-hyperion-coupon-skeleton]');
        if (!skeleton) return;
        const extra = skeleton.querySelector('[data-coupon-extra-slot]');
        if (extra && (extra.children.length > 0 || (extra.textContent || '').trim() !== '')) {
            const fragment = document.createDocumentFragment();
            fragment.append(...extra.childNodes);
            this._extraChildren = fragment;
        }
        const field = skeleton.querySelector('input[name="coupon_code"]');
        let typed = field && !field.readOnly && field.value !== field.defaultValue ? field.value : null;
        if (skeleton.querySelector('details')?.open) this._open = true;
        // The element a swap is replacing noted at htmx:beforeSwap, just
        // before this one was inserted, what this one takes over.
        const swap = handoff;
        handoff = null;
        if (swap && !swap.own) {
            if (swap.open) this._open = true;
            if (swap.typed !== null && swap.typed !== this._failedCode()) typed = swap.typed;
            if (swap.pending) {
                this._loading = true;
                this._pendingXhr = swap.pending;
            }
        }
        if (typed !== null) this._edited = true;
        this._carried = {
            typed,
            focused: !!field && field === document.activeElement,
            swap,
        };
        skeleton.remove();
    }

    /**
     * Move the captured children into the slot inside the form. Appending
     * a DocumentFragment empties it, so the second call is a no-op by
     * construction; the slot check keeps a re-render from touching the
     * nodes once they are in place.
     */
    _injectChildren() {
        const fragment = this._extraChildren;
        if (!fragment || fragment.childNodes.length === 0) return;
        const slot = this.querySelector('form[data-hyperion-coupon-form] [data-coupon-extra-slot]');
        if (!slot || slot.childNodes.length > 0) return;
        slot.appendChild(fragment);
        this._extraChildren = null;
    }

    render() {
        const applied  = (this.appliedCoupon || '').trim();
        const isCancel = applied !== '';
        const failedCode = this._failedCode();
        const refused = failedCode !== '' && !this._edited;
        const error = this._required && !isCancel
            ? (this.requiredLabel || '').trim()
            : (refused ? (this.errorMessage || '').trim() : '');
        const invalid = (this._required && !isCancel) || refused;
        const submitLabel = isCancel ? this.cancelLabel : this.applyLabel;
        // shrink-0 + nowrap: the label never breaks ("Applica sconto" wrapped and pushed the row
        // 4px past a 375px viewport); the input gives way (min-w-0) instead. While a request
        // runs the label turns transparent under the spinner, so the button keeps its width and its name.
        const btnBase =
            'relative shrink-0 whitespace-nowrap px-4 py-2 text-sm font-semibold rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors';
        const applyBtn =
            btnBase +
            ' bg-primary text-on-primary border border-primary hover:bg-primary-hover';
        const cancelBtn =
            btnBase +
            ' bg-surface-raised border border-subtle text-secondary hover:border-primary hover:text-primary';
        const btnClass = isCancel ? cancelBtn : applyBtn;

        return html`
            <section class="border-t border-subtle pt-2"
                     aria-label=${this.headingLabel}>
                <details class="group" .open=${this._open} @toggle=${this._onToggle}>
                    <summary id="hyperion-coupon-toggle" class="flex min-h-11 cursor-pointer items-center justify-between select-none">
                        <span class="text-sm font-semibold text-primary hover:text-primary-hover transition-colors">
                            ${this.headingLabel}
                        </span>
                        <svg class="w-4 h-4 text-muted transition-transform group-open:rotate-180"
                             fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
                        </svg>
                    </summary>
                    <form method="post"
                          action=${this.actionUrl}
                          data-hyperion-coupon-form
                          class="mt-3 flex flex-col gap-2"
                          hx-post=${this.actionUrl}
                          hx-target="#hyperion-coupon-form"
                          hx-swap="outerHTML"
                          @submit=${this._onSubmit}>
                        <input type="hidden" name="form_key" .value=${this.formKey}>
                        ${isCancel
                            ? html`<input type="hidden" name="remove" value="1" data-coupon-remove-flag>`
                            : nothing}
                        <div class="flex items-stretch gap-2 min-w-0">
                            <input type="text"
                                   name="coupon_code"
                                   .value=${isCancel ? applied : failedCode}
                                   placeholder=${this.placeholderLabel}
                                   class="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg bg-surface border border-field text-secondary
                                          focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary
                                          aria-[invalid=true]:border-error"
                                   ?readonly=${isCancel}
                                   aria-invalid=${invalid ? 'true' : nothing}
                                   aria-describedby=${error !== '' ? 'hyperion-coupon-error' : nothing}
                                   @input=${this._onCodeInput}
                                   aria-label=${this.inputLabel}>
                            <button type="submit"
                                    class=${btnClass}
                                    aria-busy=${this._loading ? 'true' : nothing}
                                    aria-disabled=${this._loading ? 'true' : nothing}>
                                <span class=${this._loading ? 'opacity-0' : ''}>${submitLabel}</span>
                                ${this._loading ? html`<span class="absolute inset-0 m-auto w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" aria-hidden="true"></span>` : nothing}
                            </button>
                        </div>
                        <p id=${error !== '' ? 'hyperion-coupon-error' : nothing}
                           class="min-h-10 text-sm text-error sm:min-h-5"
                           data-hyperion-coupon-message
                           ?data-hyperion-coupon-error=${error !== ''}>${error}</p>
                        <div data-coupon-extra-slot class="empty:hidden"></div>
                    </form>
                </details>
            </section>
        `;
    }
}
