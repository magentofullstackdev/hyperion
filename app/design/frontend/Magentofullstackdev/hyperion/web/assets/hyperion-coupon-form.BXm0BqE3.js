var v=Object.defineProperty;var S=(s,e,t)=>e in s?v(s,e,{enumerable:!0,configurable:!0,writable:!0,value:t}):s[e]=t;var p=(s,e,t)=>S(s,typeof e!="symbol"?e+"":e,t);import{a as C,i as w,A as d,b as m}from"./entry.OlZXf8la.js";import{b as L,c as q,e as $}from"./header.9t6igDkP.js";let f=null;const E=s=>{try{return s.matches(":focus-visible")}catch{return!1}};class _ extends C{createRenderRoot(){return this}constructor(){super(),this.appliedCoupon="",this.expanded=!1,this.actionUrl="",this.formKey="",this.attemptedCode="",this.errorMessage="",this.headingLabel="Apply Discount Code",this.placeholderLabel="Enter discount code",this.applyLabel="Apply Discount",this.cancelLabel="Cancel Coupon",this.inputLabel="Discount code",this.requiredLabel="This is a required field.",this._required=!1,this._loading=!1,this._edited=!1,this._open=!1,this._extraChildren=null,this._carried=null,this._doc=null,this._onBefore=this._onBefore.bind(this),this._onAfter=this._onAfter.bind(this),this._onBeforeSwap=this._onBeforeSwap.bind(this),this._onSettle=this._onSettle.bind(this),this._onSubmit={handleEvent:e=>this._checkCode(e),capture:!0}}connectedCallback(){var e;this._captureSkeleton(),super.connectedCallback(),this.addEventListener("htmx:beforeRequest",this._onBefore),this.addEventListener("htmx:afterRequest",this._onAfter),this.addEventListener("htmx:responseError",this._onAfter),this.addEventListener("htmx:sendError",this._onAfter),this._doc=this.ownerDocument,this._doc.addEventListener("htmx:beforeSwap",this._onBeforeSwap),(e=this._carried)!=null&&e.swap&&this._doc.addEventListener("htmx:afterSettle",this._onSettle,!0)}disconnectedCallback(){var e,t;super.disconnectedCallback(),this.removeEventListener("htmx:beforeRequest",this._onBefore),this.removeEventListener("htmx:afterRequest",this._onAfter),this.removeEventListener("htmx:responseError",this._onAfter),this.removeEventListener("htmx:sendError",this._onAfter),(e=this._doc)==null||e.removeEventListener("htmx:beforeSwap",this._onBeforeSwap),(t=this._doc)==null||t.removeEventListener("htmx:afterSettle",this._onSettle,!0),this._doc=null}firstUpdated(){this._injectChildren();const e=this.querySelector("form[data-hyperion-coupon-form]");e&&window.htmx&&typeof window.htmx.process=="function"&&window.htmx.process(e);const t=e==null?void 0:e.querySelector('input[name="coupon_code"]'),r=this._carried;this._carried=r!=null&&r.swap?{swap:r.swap}:null,t&&r&&r.typed!==null&&!t.readOnly&&(t.value=r.typed),(this._failedCode()!==""||r!=null&&r.focused)&&(t==null||t.focus({preventScroll:!0}))}willUpdate(e){const t=this.expanded||(this.appliedCoupon||"").trim()!==""||this._failedCode()!=="";if(!this.hasUpdated){this._open=this._open||t;return}t&&!this._open&&(e.has("expanded")||e.has("appliedCoupon")||e.has("attemptedCode"))&&(this._open=!0)}_onToggle(e){const t=e.currentTarget;t&&this._open!==t.open&&(this._open=t.open)}_failedCode(){return(this.appliedCoupon||"").trim()!==""?"":(this.attemptedCode||"").trim()}_onCodeInput(){this._edited=!0,this._required=!1}_checkCode(e){var r;if(this._loading){e.preventDefault(),e.stopImmediatePropagation();return}const t=(r=e.currentTarget)==null?void 0:r.querySelector('input[name="coupon_code"]');!t||t.readOnly||t.value.trim()!==""||(e.preventDefault(),e.stopImmediatePropagation(),this._required=!0,t.focus({preventScroll:!0}),L(this.requiredLabel,{assertive:!0}))}_onBeforeSwap(e){var u;const t=e.detail??{},r=t.target;if(!r||typeof r.contains!="function"||!r.contains(this))return;const i=this.ownerDocument,o=q(i),n=!o||o===i.body||!o.isConnected,l=(u=t.requestConfig)==null?void 0:u.elt;let a=null,h=!1;!n&&this.contains(o)?(a=o.closest("summary")?"toggle":"form",h=E(o)):n&&l&&this.contains(l)&&(a="form"),f=a?{control:a,scroll:h,xhr:t.xhr??null}:null}_onSettle(e){var o,n,l,a;const t=(o=this._carried)==null?void 0:o.swap;if(!t){(n=this._doc)==null||n.removeEventListener("htmx:afterSettle",this._onSettle,!0);return}const r=e.target;if((((l=e.detail)==null?void 0:l.xhr)??null)!==t.xhr||!r||typeof r.contains!="function"||!r.contains(this))return;this._carried=null,(a=this._doc)==null||a.removeEventListener("htmx:afterSettle",this._onSettle,!0);const i=()=>$(this._focusTargets(t.control,t.scroll),{scroll:t.scroll});this.hasUpdated?i():this.updateComplete.then(i)}_focusTargets(e,t=!1){const r=()=>this.querySelector("details > summary"),i=n=>()=>this.querySelector(`form[data-hyperion-coupon-form] ${n}`),o=i('button[type="submit"]');return e==="toggle"?[r]:(this.appliedCoupon||"").trim()!==""?[o,r]:this._open?t?[i('input[name="coupon_code"]'),o,r]:[o,r]:[r]}updated(){this._injectChildren()}_onBefore(){this._loading=!0}_onAfter(){this._loading=!1}_captureSkeleton(){var o;const e=this.querySelector(":scope > [data-hyperion-coupon-skeleton]");if(!e)return;const t=e.querySelector("[data-coupon-extra-slot]");if(t&&(t.children.length>0||(t.textContent||"").trim()!=="")){const n=document.createDocumentFragment();n.append(...t.childNodes),this._extraChildren=n}const r=e.querySelector('input[name="coupon_code"]'),i=r&&!r.readOnly&&r.value!==r.defaultValue?r.value:null;i!==null&&(this._edited=!0),(o=e.querySelector("details"))!=null&&o.open&&(this._open=!0),this._carried={typed:i,focused:!!r&&r===document.activeElement,swap:f},f=null,e.remove()}_injectChildren(){const e=this._extraChildren;if(!e||e.childNodes.length===0)return;const t=this.querySelector("form[data-hyperion-coupon-form] [data-coupon-extra-slot]");!t||t.childNodes.length>0||(t.appendChild(e),this._extraChildren=null)}render(){const e=(this.appliedCoupon||"").trim(),t=e!=="",r=this._failedCode(),i=r!==""&&!this._edited,o=this._required&&!t?(this.requiredLabel||"").trim():i?(this.errorMessage||"").trim():"",n=this._required&&!t||i,l=t?this.cancelLabel:this.applyLabel,a="relative shrink-0 whitespace-nowrap px-4 py-2 text-sm font-semibold rounded-lg focus:outline-none focus:ring-2 focus:ring-primary transition-colors",h=a+" bg-primary text-on-primary border border-primary hover:bg-primary-hover",u=a+" bg-surface-raised border border-subtle text-secondary hover:border-primary hover:text-primary",x=t?u:h;return m`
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
                        ${t?m`<input type="hidden" name="remove" value="1" data-coupon-remove-flag>`:d}
                        <div class="flex items-stretch gap-2 min-w-0">
                            <input type="text"
                                   name="coupon_code"
                                   .value=${t?e:r}
                                   placeholder=${this.placeholderLabel}
                                   class="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg bg-surface border border-field text-secondary
                                          focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary
                                          aria-[invalid=true]:border-error"
                                   ?readonly=${t}
                                   aria-invalid=${n?"true":d}
                                   aria-describedby=${o!==""?"hyperion-coupon-error":d}
                                   @input=${this._onCodeInput}
                                   aria-label=${this.inputLabel}>
                            <button type="submit"
                                    class=${x}
                                    aria-busy=${this._loading?"true":d}
                                    aria-disabled=${this._loading?"true":d}>
                                <span class=${this._loading?"opacity-0":""}>${l}</span>
                                ${this._loading?m`<span class="absolute inset-0 m-auto w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" aria-hidden="true"></span>`:d}
                            </button>
                        </div>
                        <p id=${o!==""?"hyperion-coupon-error":d}
                           class="min-h-10 text-sm text-error sm:min-h-5"
                           data-hyperion-coupon-message
                           ?data-hyperion-coupon-error=${o!==""}>${o}</p>
                        <div data-coupon-extra-slot class="empty:hidden"></div>
                    </form>
                </details>
            </section>
        `}}p(_,"properties",{appliedCoupon:{type:String,attribute:"applied-coupon"},expanded:{type:Boolean},actionUrl:{type:String,attribute:"action-url"},formKey:{type:String,attribute:"form-key"},attemptedCode:{type:String,attribute:"attempted-code"},errorMessage:{type:String,attribute:"error-message"},headingLabel:{type:String,attribute:"heading-label"},placeholderLabel:{type:String,attribute:"placeholder-label"},applyLabel:{type:String,attribute:"apply-label"},cancelLabel:{type:String,attribute:"cancel-label"},inputLabel:{type:String,attribute:"input-label"},requiredLabel:{type:String,attribute:"required-label"},_required:{state:!0},_loading:{state:!0},_edited:{state:!0},_open:{state:!0}}),p(_,"styles",w``);const b="hyperion-coupon-form";var y;const k=((y=window.hyperion)==null?void 0:y.define)??((s,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([s,e]));var c,g;(g=(c=window.hyperion)==null?void 0:c.isClaimed)!=null&&g.call(c,b)||k(b,_);
//# sourceMappingURL=hyperion-coupon-form.BXm0BqE3.js.map
