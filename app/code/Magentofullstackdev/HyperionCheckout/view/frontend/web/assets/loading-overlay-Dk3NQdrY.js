import{i as c,g as i,A as r,t as s,b as l,bk as p,w as m}from"./checkout-noya_W3d.js";import{e as d,l as h}from"./checkout-app-CobJcZIi.js";class f extends d(c){constructor(){super(...arguments),this._keepOpen=e=>{e.preventDefault()}}createRenderRoot(){return this}render(){const e=i();return e.sessionExpired.get()?l`
            <dialog class="w-full max-w-md rounded-md border border-subtle bg-surface p-0 text-brand shadow-lg backdrop:bg-black/40"
                    aria-labelledby="hc-session-expired-message"
                    data-session-expired
                    @cancel=${this._keepOpen}>
                <div class="p-4 space-y-3">
                    <p id="hc-session-expired-message" class="text-sm">
                        ${s("Hyperion_Checkout::error_session_expired")}
                    </p>
                    ${e.orderOutcome.get()==="unknown"?l`<p class="text-sm text-danger" data-session-expired-order>
                                   ${s("Hyperion_Checkout::order_outcome_unknown")}
                               </p>`:r}
                    <a href=${h()}
                       data-session-expired-login
                       class="inline-flex items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-medium text-on-accent hover:bg-accent/90 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2">
                        ${s("Hyperion_Checkout::sign_in_again")}
                    </a>
                </div>
            </dialog>
        `:r}updated(){const e=this.querySelector("dialog[data-session-expired]");!e||e.open||(typeof e.showModal=="function"?e.showModal():e.setAttribute("open",""))}}customElements.get("hc-session-expired")||customElements.define("hc-session-expired",f);const _=400,a="HC-SESSION-EXPIRED";class g extends d(c){constructor(){super(...arguments),this._slow=!1,this._slowTimer=null,this._shown=!1,this._inerted=new Set,this._focusBefore=null,this._openingText=null}createRenderRoot(){return this}disconnectedCallback(){super.disconnectedCallback(),this._stopSlowTimer(),this._release(),this._shown=!1}_visible(){const e=i(),t=e.orderOutcome.get(),n=e.orderStep.get();return t==="placed"||n==="submitting"||n==="confirming"?!0:n==="preparing"?this._slow:e.isPlacingOrder.get()&&t==="none"}_paymentOpen(){return i().orderContinuation.get()==="open"}_text(){const e=i();if(this._paymentOpen())return s("Hyperion_Checkout::order_payment_open");const t=e.orderNumber.get();return e.orderOutcome.get()==="placed"&&t!==null?s("Hyperion_Checkout::order_received_number",{number:t}):e.orderStep.get()==="confirming"?s("Hyperion_Checkout::order_confirming"):s("Hyperion_Checkout::placing_order")}render(){if(!this._visible())return this._openingText=null,r;const e=this._text(),t=this._paymentOpen(),n=t?s("Hyperion_Checkout::order_payment_open_next"):"",o=t?`${e} ${n}`:e;return this._openingText??=o,l`
            <div data-loading-overlay
                 class="fixed inset-0 z-50 bg-brand/60 flex items-center justify-center">
                <div role="dialog"
                     aria-modal="true"
                     aria-labelledby="hc-order-overlay-text"
                     aria-describedby=${t?"hc-order-overlay-next":r}
                     tabindex="-1"
                     data-loading-overlay-box
                     data-order-payment-open=${t?"":r}
                     class="bg-surface rounded-md p-6 shadow-lg max-w-sm text-center space-y-3 focus:outline-none">
                    ${t?r:l`<span class="inline-block w-10 h-10 rounded-full border-4 border-accent border-t-transparent animate-spin"
                                     aria-hidden="true"></span>`}
                    <p id="hc-order-overlay-text" class="text-sm font-medium text-brand">${e}</p>
                    <p class="sr-only" role="status" data-loading-overlay-status>${o===this._openingText?"":o}</p>
                    ${t?l`<p id="hc-order-overlay-next" class="text-sm text-brand">${n}</p>
                              <a href=${`${p(m(),window.location.origin)}/`}
                                 class="inline-flex min-h-6 items-center rounded text-sm font-medium text-accent underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">
                                  ${s("Hyperion_Checkout::continue_shopping")}
                              </a>`:r}
                </div>
            </div>
        `}updated(){const e=i().orderStep.get()==="preparing";e&&!this._slow&&this._slowTimer===null?this._slowTimer=setTimeout(()=>{this._slowTimer=null,this._slow=!0,this.requestUpdate()},_):!e&&(this._slow||this._slowTimer!==null)&&(this._stopSlowTimer(),this._slow=!1);const t=this._visible();t&&this._shown&&this._paymentOpen()&&this._takeLostFocus(),t!==this._shown&&(this._shown=t,t?this._cover():this._release())}_stopSlowTimer(){this._slowTimer!==null&&clearTimeout(this._slowTimer),this._slowTimer=null}_cover(){const e=document.activeElement;this._focusBefore=e instanceof HTMLElement&&e!==document.body?e:null;let t=this;for(;t.parentElement!==null&&t.parentElement!==document.body;){const n=t.parentElement;for(const o of Array.from(n.children))o===t||o.tagName===a||o.hasAttribute("inert")||(o.setAttribute("inert",""),this._inerted.add(o));t=n}e?.closest(a)==null&&this.querySelector("[data-loading-overlay-box]")?.focus({preventScroll:!0})}_takeLostFocus(){const e=document.activeElement;(e===null||e===document.body)&&this.querySelector("[data-loading-overlay-box]")?.focus({preventScroll:!0})}_release(){for(const t of this._inerted)t.removeAttribute("inert");this._inerted.clear();const e=this._focusBefore;this._focusBefore=null,e!==null&&e.isConnected&&(document.activeElement===null||document.activeElement===document.body)&&e.focus({preventScroll:!0})}}customElements.get("loading-overlay")||customElements.define("loading-overlay",g);export{g as LoadingOverlay,_ as OVERLAY_PREPARE_DELAY_MS};
//# sourceMappingURL=loading-overlay-Dk3NQdrY.js.map
