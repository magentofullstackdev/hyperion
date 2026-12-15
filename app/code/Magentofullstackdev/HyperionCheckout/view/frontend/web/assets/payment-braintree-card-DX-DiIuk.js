import{i as g,A as d,b as c}from"./checkout-CshfKLa-.js";import{a as h}from"./checkout-app-lXAXvPvb.js";import{f as T}from"./payment-host-DFkHinLZ.js";import{g as y,B as D,i as E,a as I,l as C,b as v}from"./quote--dgbPFfx.js";import{d as m,e as u}from"./call-BB1HnD-u.js";import{H as F,r as x}from"./hosted-field-box-DYR2Szrk.js";import{v as S}from"./verify-card-DBc6vQgJ.js";import"./context-DZR8dEpe.js";import"./load-script-DNHf_Ah2.js";import"./slot-render-CFeoZkEE.js";var O=Object.defineProperty,_=(o,e,t,r)=>{for(var i=void 0,n=o.length-1,s;n>=0;n--)(s=o[n])&&(i=s(e,t,i)||i);return i&&O(e,t,i),i};const w={number:"Card number",expirationDate:"Expiry date",cvv:"Security code (CVV)"},$={number:"Enter a valid card number.",expirationDate:"Enter a valid expiry date.",cvv:"Enter a valid security code."},L={HOSTED_FIELDS_FIELDS_EMPTY:"Enter your card details to continue.",HOSTED_FIELDS_FIELDS_INVALID:"Some card details are not valid. Check the highlighted fields.",HOSTED_FIELDS_TOKENIZATION_FAIL_ON_DUPLICATE:"This card is already stored in your account. Pick it from your stored cards or use another one.",HOSTED_FIELDS_TOKENIZATION_CVV_VERIFICATION_FAILED:"The security code could not be verified. Check it and try again.",HOSTED_FIELDS_TOKENIZATION_NETWORK_ERROR:"The payment service could not be reached. Check your connection and try again."},k={HOSTED_FIELDS_FIELDS_EMPTY:"incomplete",HOSTED_FIELDS_FIELDS_INVALID:"incomplete",HOSTED_FIELDS_TOKENIZATION_FAIL_ON_DUPLICATE:"incomplete",HOSTED_FIELDS_TOKENIZATION_CVV_VERIFICATION_FAILED:"declined"},A="Your card could not be processed. Check the details or use another card.",N="The payment form is still loading. Please wait a moment and try again.",b="{type} cards are not accepted. Please use another card.";function B(o,e,t){const r=o.ccTypesMapper[e];if(!r)return null;const i=t?o.countrySpecificCardTypes[t]:void 0;return(i?o.availableCardTypes.filter(s=>i.includes(s)):o.availableCardTypes).includes(r)?r:null}class l extends g{constructor(){super(...arguments),this.options={},this.config={},this.token=null,this._status="loading",this._fields={number:{isFocused:!1,showError:!1},expirationDate:{isFocused:!1,showError:!1},cvv:{isFocused:!1,showError:!1}},this._brand=null,this._saveCard=!1,this._hostedFields=null,this._generation=0,this._pending=null,this._onRetry=()=>{this._init()}}static{this.hyperionApi="1"}static canMakePayment(e){const t=y({payment:{[D]:{...e.config}}});return!!(t?.isActive&&t.clientToken)}static hyperionRecaptchaAction(e){return e.hyperion?.recaptcha?.braintree?"braintree":"place_order"}createRenderRoot(){return this}get _services(){const e=T(this.context);if(e===null)throw new Error("the Braintree card renderer needs the first-party context");return e}_config(){return y(this._services.config())}_emit(e,t={}){this.dispatchEvent(new CustomEvent(`hyperion-payment:${e}`,{bubbles:!0,composed:!0,detail:t}))}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>this._init())}disconnectedCallback(){super.disconnectedCallback(),this._generation++,this._teardown()}render(){const e=this._config(),t=e!==null&&E(this._services.config(),e.ccVaultCode);return c`
            <div class="space-y-3">
                ${this._status==="error"?this._renderInitError():d}
                ${this._status==="loading"?c`<p class="text-sm text-muted" role="status" aria-live="polite">
                          ${this.context.t("Loading the secure card form...")}
                      </p>`:d}
                <div class="space-y-3 ${this._status==="error"?"hidden":""}">
                    ${this._renderField("number")}
                    <div class="grid grid-cols-2 gap-3">
                        ${this._renderField("expirationDate")}
                        ${e?.useCvv?this._renderField("cvv"):d}
                    </div>
                    ${t?c`<hc-checkbox
                                  name="braintree_save_card"
                                  label=${this.context.t("Save this card for future purchases")}
                                  .checked=${this._saveCard}
                                  @value-change=${this._onSaveCardChange}
                              ></hc-checkbox>`:d}
                </div>
            </div>
        `}_renderInitError(){return c`
            <div role="alert"
                 class="rounded-md border border-danger/40 bg-danger/5 p-3 flex items-start gap-3">
                <p class="flex-1 text-sm text-error-strong">${this.context.t("The secure payment form could not be loaded. Try again or choose another payment method.")}</p>
                <button type="button"
                        class="text-xs text-error-strong hover:underline"
                        @click=${this._onRetry}>
                    ${this.context.t("Try again")}
                </button>
            </div>
        `}_renderField(e){const t=this._fields[e],r=e==="number"&&this._brand!==null&&!this._isBrandAccepted(),i=t.showError||r,n=`hc-bt-${e}-label`,s=`hc-bt-${e}-err`,a=r?this.context.t(b,{type:this._brand?.niceType??""}):this.context.t($[e]);return c`
            <div>
                <div class="flex items-center justify-between gap-2">
                    <label id=${n}
                           class="block text-sm font-medium text-brand"
                           @click=${()=>this._hostedFields?.focus(e)}>
                        ${this.context.t(w[e])}
                        <span aria-hidden="true" class="text-danger">*</span>
                    </label>
                    ${e==="number"&&this._brand?c`<span class="text-xs font-medium text-muted" data-card-brand>${this._brand.niceType}</span>`:d}
                </div>
                <div data-hosted-field=${e}
                     role="group"
                     aria-labelledby=${n}
                     aria-describedby=${i?s:""}
                     class="${F} ${i?"border-danger":"border-field"} ${t.isFocused?"ring-2 ring-accent":""}"></div>
                ${i?c`<p id=${s} class="mt-1 text-sm text-danger">${a}</p>`:d}
            </div>
        `}async _init(){const e=++this._generation,t=()=>e!==this._generation||!this.isConnected;this._status="loading";try{const r=this._config();if(!r?.clientToken)throw new Error("missing Braintree client token");const[i,n]=await Promise.all([I(this.context,r.clientToken),C(this.context,"hosted-fields")]);if(v(this.context,r.clientToken),t())return;await this._teardown();const s=await n.create({client:i,fields:this._fieldOptions(r),styles:x(this.context)});if(t()){s.teardown().catch(()=>{});return}s.on("validityChange",a=>this._onValidityChange(a)),s.on("cardTypeChange",a=>this._onCardTypeChange(a)),s.on("focus",a=>this._patchField(a.emittedBy,{isFocused:!0})),s.on("blur",a=>this._onBlur(a)),this._hostedFields=s,this._status="ready",this._emit("ready")}catch(r){if(t())return;console.error(`[hyperion-checkout] Braintree hosted fields could not be initialized: ${m(r)}`),this._status="error",this._emit("ready")}}async _teardown(){const e=this._hostedFields;if(this._hostedFields=null,!!e)try{await e.teardown()}catch(t){console.error(`[hyperion-checkout] Braintree hosted fields teardown failed: ${m(t)}`)}}_fieldOptions(e){const t=i=>{const n=this.querySelector(`[data-hosted-field="${i}"]`);if(!n)throw new Error(`hosted field container "${i}" is missing`);return n},r={number:{container:t("number"),placeholder:"4111 1111 1111 1111"},expirationDate:{container:t("expirationDate"),placeholder:this.context.t("MM/YY")}};return e.useCvv&&(r.cvv={container:t("cvv"),placeholder:"123"}),r}_patchField(e,t){this._fields={...this._fields,[e]:{...this._fields[e],...t}}}_onValidityChange(e){const t=e.fields[e.emittedBy];t&&this._patchField(e.emittedBy,{showError:!t.isValid&&!t.isPotentiallyValid})}_onBlur(e){const t=e.fields[e.emittedBy];this._patchField(e.emittedBy,{isFocused:!1,...t?{showError:!t.isValid&&!t.isEmpty}:{}})}_onCardTypeChange(e){const t=e.cards.length===1?e.cards[0]:void 0;this._brand=t?{type:t.type,niceType:t.niceType}:null}_isBrandAccepted(){const e=this._config();return!e||!this._brand?!0:B(e,this._brand.type,this._services.quote().billingAddress?.country_id??null)!==null}_onSaveCardChange(e){this._saveCard=e.detail.checked}async getPaymentData(){return{additional_data:await this.collectPaymentData()}}collectPaymentData(){return this._pending||(this._pending=this._collect().finally(()=>{this._pending=null})),this._pending}async _collect(){const e=this._config(),t=this._hostedFields;if(!e||!t||this._status!=="ready")throw u(this.context.t(N),"incomplete");if(!this._isBrandAccepted())throw u(this.context.t(b,{type:this._brand?.niceType??""}),"incomplete");let r;try{r=await t.tokenize({})}catch(a){const p=this._explainTokenizeError(a),f=k[a?.code??""];throw f?u(p,f):new Error(p,{cause:a})}const i=E(this._services.config(),e.ccVaultCode);this._emit("busy",{busy:!0});let n;try{n=await S(this.context,{authorization:e.clientToken,nonce:r.nonce,bin:r.details.bin??"",storedCard:!1,savingCard:i&&this._saveCard})}finally{this._emit("busy",{busy:!1})}const s=await v(this.context,e.clientToken);return{payment_method_nonce:n,...s?{device_data:s}:{},...i?{is_active_payment_token_enabler:this._saveCard}:{}}}_explainTokenizeError(e){const t=e?.code??"",i=this._config()?.useCvv??!1?["number","expirationDate","cvv"]:["number","expirationDate"];if(t==="HOSTED_FIELDS_FIELDS_EMPTY")for(const n of i)this._patchField(n,{showError:!0});if(t==="HOSTED_FIELDS_FIELDS_INVALID"){const n=e.details?.invalidFieldKeys??[];for(const s of i)n.includes(s)&&this._patchField(s,{showError:!0})}return this.context.t(L[t]??A)}}_([h()],l.prototype,"_status");_([h()],l.prototype,"_fields");_([h()],l.prototype,"_brand");_([h()],l.prototype,"_saveCard");customElements.get("hc-payment-braintree-card")||customElements.define("hc-payment-braintree-card",l);export{l as PaymentBraintreeCard,B as resolveAcceptedCardType};
//# sourceMappingURL=payment-braintree-card-DX-DiIuk.js.map
