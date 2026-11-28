var b=Object.defineProperty;var y=(o,e,t)=>e in o?b(o,e,{enumerable:!0,configurable:!0,writable:!0,value:t}):o[e]=t;var l=(o,e,t)=>y(o,typeof e!="symbol"?e+"":e,t);import{i as _,a as g,A as n,b as d}from"./lit-element.CGWggwb8.js";class p extends _{createRenderRoot(){return this}constructor(){super(),this.appliedCoupon="",this.expanded=!1,this.actionUrl="",this.formKey="",this.attemptedCode="",this.errorMessage="",this.headingLabel="Apply Discount Code",this.placeholderLabel="Enter discount code",this.applyLabel="Apply Discount",this.cancelLabel="Cancel Coupon",this.inputLabel="Discount code",this._loading=!1,this._edited=!1,this._open=!1,this._extraChildren=null,this._carried=null,this._onBefore=this._onBefore.bind(this),this._onAfter=this._onAfter.bind(this)}connectedCallback(){this._captureSkeleton(),super.connectedCallback(),this.addEventListener("htmx:beforeRequest",this._onBefore),this.addEventListener("htmx:afterRequest",this._onAfter),this.addEventListener("htmx:responseError",this._onAfter),this.addEventListener("htmx:sendError",this._onAfter)}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener("htmx:beforeRequest",this._onBefore),this.removeEventListener("htmx:afterRequest",this._onAfter),this.removeEventListener("htmx:responseError",this._onAfter),this.removeEventListener("htmx:sendError",this._onAfter)}firstUpdated(){this._injectChildren();const e=this.querySelector("form[data-hyperion-coupon-form]");e&&window.htmx&&typeof window.htmx.process=="function"&&window.htmx.process(e);const t=e==null?void 0:e.querySelector('input[name="coupon_code"]'),r=this._carried;this._carried=null,t&&r&&r.typed!==null&&!t.readOnly&&(t.value=r.typed),(this._failedCode()!==""||r!=null&&r.focused)&&(t==null||t.focus({preventScroll:!0}))}willUpdate(e){const t=this.expanded||(this.appliedCoupon||"").trim()!==""||this._failedCode()!=="";if(!this.hasUpdated){this._open=this._open||t;return}t&&!this._open&&(e.has("expanded")||e.has("appliedCoupon")||e.has("attemptedCode"))&&(this._open=!0)}_onToggle(e){const t=e.currentTarget;t&&this._open!==t.open&&(this._open=t.open)}_failedCode(){return(this.appliedCoupon||"").trim()!==""?"":(this.attemptedCode||"").trim()}_onCodeInput(){this._edited=!0}updated(){this._injectChildren()}_onBefore(){this._loading=!0}_onAfter(){this._loading=!1}_captureSkeleton(){var s;const e=this.querySelector(":scope > [data-hyperion-coupon-skeleton]");if(!e)return;const t=e.querySelector("[data-coupon-extra-slot]");if(t&&(t.children.length>0||(t.textContent||"").trim()!=="")){const a=document.createDocumentFragment();a.append(...t.childNodes),this._extraChildren=a}const r=e.querySelector('input[name="coupon_code"]'),i=r&&!r.readOnly&&r.value!==r.defaultValue?r.value:null;i!==null&&(this._edited=!0),(s=e.querySelector("details"))!=null&&s.open&&(this._open=!0),this._carried={typed:i,focused:!!r&&r===document.activeElement},e.remove()}_injectChildren(){const e=this._extraChildren;if(!e||e.childNodes.length===0)return;const t=this.querySelector("form[data-hyperion-coupon-form] [data-coupon-extra-slot]");!t||t.childNodes.length>0||(t.appendChild(e),this._extraChildren=null)}render(){const e=(this.appliedCoupon||"").trim(),t=e!=="",r=this._failedCode(),i=r!==""&&!this._edited?(this.errorMessage||"").trim():"",s=r!==""&&!this._edited,a=t?this.cancelLabel:this.applyLabel,h="relative shrink-0 whitespace-nowrap px-4 py-2 text-sm font-semibold rounded-lg focus:outline-none focus:ring-2 focus:ring-primary transition-colors",u=h+" bg-primary text-on-primary border border-primary hover:bg-primary-hover",m=h+" bg-surface-raised border border-subtle text-secondary hover:border-primary hover:text-primary",f=t?m:u;return d`
            <section class="bg-surface rounded-xl border border-subtle p-4"
                     aria-label=${this.headingLabel}>
                <details class="group" .open=${this._open} @toggle=${this._onToggle}>
                    <summary class="flex cursor-pointer items-center justify-between select-none">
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
                          hx-swap="outerHTML">
                        <input type="hidden" name="form_key" .value=${this.formKey}>
                        ${t?d`<input type="hidden" name="remove" value="1" data-coupon-remove-flag>`:n}
                        <div class="flex items-stretch gap-2 min-w-0">
                            <input type="text"
                                   name="coupon_code"
                                   .value=${t?e:r}
                                   placeholder=${this.placeholderLabel}
                                   class="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg bg-surface border border-subtle text-secondary
                                          focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary
                                          aria-[invalid=true]:border-error"
                                   ?readonly=${t}
                                   aria-invalid=${s?"true":n}
                                   aria-describedby=${i!==""?"hyperion-coupon-error":n}
                                   @input=${this._onCodeInput}
                                   aria-label=${this.inputLabel}>
                            <button type="submit"
                                    class=${f}
                                    aria-busy=${this._loading?"true":n}
                                    ?disabled=${this._loading}>
                                <span class=${this._loading?"opacity-0":""}>${a}</span>
                                ${this._loading?d`<span class="absolute inset-0 m-auto w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" aria-hidden="true"></span>`:n}
                            </button>
                        </div>
                        <p id=${i!==""?"hyperion-coupon-error":n}
                           class="min-h-10 text-sm text-error sm:min-h-5"
                           data-hyperion-coupon-message
                           ?data-hyperion-coupon-error=${i!==""}>${i}</p>
                        <div data-coupon-extra-slot class="empty:hidden"></div>
                    </form>
                </details>
            </section>
        `}}l(p,"properties",{appliedCoupon:{type:String,attribute:"applied-coupon"},expanded:{type:Boolean},actionUrl:{type:String,attribute:"action-url"},formKey:{type:String,attribute:"form-key"},attemptedCode:{type:String,attribute:"attempted-code"},errorMessage:{type:String,attribute:"error-message"},headingLabel:{type:String,attribute:"heading-label"},placeholderLabel:{type:String,attribute:"placeholder-label"},applyLabel:{type:String,attribute:"apply-label"},cancelLabel:{type:String,attribute:"cancel-label"},inputLabel:{type:String,attribute:"input-label"},_loading:{state:!0},_edited:{state:!0},_open:{state:!0}}),l(p,"styles",g``);var c;const x=((c=window.hyperion)==null?void 0:c.define)??((o,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([o,e]));x("hyperion-coupon-form",p);
//# sourceMappingURL=hyperion-coupon-form.mTURLL6I.js.map
