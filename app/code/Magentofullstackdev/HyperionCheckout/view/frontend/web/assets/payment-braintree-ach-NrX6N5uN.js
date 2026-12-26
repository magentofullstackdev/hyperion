import{i as O,A as v,b as d}from"./checkout-noya_W3d.js";import{e as I,o as y,a as l}from"./checkout-app-CobJcZIi.js";import{a as z,f as R,l as x,w as D}from"./payment-host-rkRJ1aNp.js";import{r as $,s as B,i as S,a as P,l as U,b as N}from"./config-C3EYKub9.js";import{d as m,e as p}from"./call-XdXJcOAH.js";import{f as F,r as X}from"./format-DwtUC9_g.js";import"./context-C-QbALbh.js";import"./load-script-DNHf_Ah2.js";import"./slot-render-DbTLqjRx.js";var q=Object.defineProperty,h=(n,t,e,r)=>{for(var i=void 0,s=n.length-1,a;s>=0;s--)(a=n[s])&&(i=a(t,e,i)||i);return i&&q(t,e,i),i};const o="hc-bt-ach",w=`${o}-authorization`,_=`${o}-mandate`,T=`${o}-authorization-msg`;function u(n){const t=n.replace(/[\s-]/g,"");return/^\d*$/.test(t)?t:null}function H(n){const t=u(n);return t!==null&&t.length>=8&&t.length<=9}function K(n){const t=u(n);return t!==null&&t.length>=4&&t.length<=17}function L(n){const t=`By clicking ${n.button}, I authorize Braintree, a service of PayPal, on behalf of ${n.storeName} to verify my bank account information using bank information and consumer reports and I authorize ${n.storeName} to initiate an ACH/electronic debit to my checking/savings account, Depository Name: ${n.holder}, Routing Number: ${n.routing} and Account Number: ${n.account}, `;return n.storedOnFile?`${t}that will be stored on file, and debited on or after the due date. I agree the ACH transactions I authorize comply with all applicable laws. I understand that this authorization will remain in full force and effect until I notify ${n.storeName} that I wish to revoke this authorization.`:`${t}in the amount of $${n.amount} on ${n.date}. I agree the ACH transactions I authorize comply with all applicable laws.`}function M(n,t){const e=n?.code;return e==="US_BANK_ACCOUNT_TOKENIZATION_CLIENT_ERROR"||e==="US_BANK_ACCOUNT_TOKENIZATION_FAILED"?p(t("There was an error with the provided bank details. Please check and try again."),"declined"):e==="US_BANK_ACCOUNT_TOKENIZATION_NETWORK_ERROR"?new Error(t("The bank account could not be verified because of a connection problem. Please try again."),{cause:n}):new Error(t("The bank account could not be verified. Please try again or choose another payment method."),{cause:n})}class c extends I(O){constructor(){super(...arguments),this.options={},this.config={},this.token=null,this._status="idle",this._alert=null,this._values={routing:"",account:"",accountType:"checking",ownershipType:"personal",firstName:"",lastName:"",businessName:""},this._authorized=!1,this._save=!1,this._touched=new Set,this._instance=null,this._generation=0,this._initQueued=!1,this._ordering=!1,this._onRetry=()=>{this._status="idle",this._alert=null,z(this)}}static{this.hyperionApi="1"}static canMakePayment(t){const e=$({payment:{[B]:{...t.config}}});return!!(e?.isActive&&e.clientToken)&&t.snapshot?.currency.base==="USD"}static hyperionRecaptchaAction(){return null}createRenderRoot(){return this}get _services(){const t=R(this.context);if(t===null)throw new Error("the Braintree ACH renderer needs the first-party context");return t}_config(){return $(this._services.config())}_vaultEnabled(){const t=this._config();return t!==null&&S(this._services.config(),t.vaultCode)}_billingInUs(){const t=this._services.quote().billingAddress?.country_id;return t===void 0||t===""||t==="US"}connectedCallback(){super.connectedCallback(),this._reported=void 0,this.dispatchEvent(new CustomEvent("hyperion-payment:ready",{bubbles:!0,composed:!0,detail:{}}))}disconnectedCallback(){super.disconnectedCallback(),this._generation++,this._status="idle",this._teardown()}_errorOf(t){const e=this._values;switch(t){case"routing":return e.routing.trim()===""?this.context.t("This is a required field."):H(e.routing)?"":this.context.t("Enter a valid routing number.");case"account":return e.account.trim()===""?this.context.t("This is a required field."):K(e.account)?"":this.context.t("Enter a valid account number.");case"firstName":return e.ownershipType==="personal"&&e.firstName.trim()===""?this.context.t("This is a required field."):"";case"lastName":return e.ownershipType==="personal"&&e.lastName.trim()===""?this.context.t("This is a required field."):"";case"businessName":return e.ownershipType==="business"&&e.businessName.trim()===""?this.context.t("This is a required field."):"";case"authorized":return this._authorized?"":this.context.t("Confirm the proof of authorization to pay by ACH Direct Debit.")}}_fields(){return this._values.ownershipType==="personal"?["routing","account","firstName","lastName","authorized"]:["routing","account","businessName","authorized"]}_firstError(){if(!this._billingInUs())return this._usOnlyNote();for(const t of this._fields()){const e=this._errorOf(t);if(e!=="")return e}return null}_usOnlyNote(){return this.context.t("ACH Direct Debit needs a billing address in the United States.")}_shownError(t){return this._touched.has(t)?this._errorOf(t):""}_holder(){const t=this._values;return t.ownershipType==="business"?t.businessName.trim()||"XXXX":`${t.firstName.trim()} ${t.lastName.trim()}`.trim()||"XXXX"}_mandateText(){return L({button:this.context.t("Place Order"),storeName:this._config()?.storeName??"",holder:this._holder(),routing:u(this._values.routing)||"XXXX",account:u(this._values.account)||"XXXX",amount:F(this._services.quote().totals?.base_grand_total),date:new Date().toLocaleDateString("en-US"),storedOnFile:this._vaultEnabled()&&this._save})}render(){const t=this._billingInUs(),e=this._status==="error",r=t?this._status==="loading"?this.context.t("Loading the bank account form..."):null:this._usOnlyNote(),i=this._values,s=this._shownError("authorized");return d`
            <div>
                ${x("status",r,"mb-3 text-sm text-muted")}
                ${x("alert",this._alert,"mb-3 text-sm text-danger")}
                ${e?d`<button type="button"
                                   class="mb-3 text-sm text-primary-strong hover:underline"
                                   @click=${this._onRetry}>
                              ${this.context.t("Try again")}
                          </button>`:v}
                <div class="space-y-3 ${t&&!e?"":"hidden"}" data-ach-form>
                    <div class="grid gap-3 sm:grid-cols-2">
                        ${this._textField("routing",this.context.t("Routing Number"),i.routing,{numeric:!0})}
                        ${this._textField("account",this.context.t("Account Number"),i.account,{numeric:!0})}
                    </div>
                    <div class="grid gap-3 sm:grid-cols-2">
                        <hc-select-input
                            id-prefix=${o}
                            name="accountType"
                            label=${this.context.t("Account Type")}
                            .value=${i.accountType}
                            .options=${[{value:"checking",label:this.context.t("Checking account")},{value:"savings",label:this.context.t("Savings account")}]}
                            @value-change=${this._onChange}
                        ></hc-select-input>
                        <hc-select-input
                            id-prefix=${o}
                            name="ownershipType"
                            label=${this.context.t("Ownership Type")}
                            .value=${i.ownershipType}
                            .options=${[{value:"personal",label:this.context.t("Personal account")},{value:"business",label:this.context.t("Business account")}]}
                            @value-change=${this._onChange}
                        ></hc-select-input>
                    </div>
                    ${i.ownershipType==="personal"?d`<div class="grid gap-3 sm:grid-cols-2">
                              ${this._textField("firstName",this.context.t("First Name"),i.firstName,{autocomplete:"given-name"})}
                              ${this._textField("lastName",this.context.t("Last Name"),i.lastName,{autocomplete:"family-name"})}
                          </div>`:this._textField("businessName",this.context.t("Business Name"),i.businessName,{autocomplete:"organization"})}
                    <div>
                        <label for=${w} class="inline-flex min-h-6 cursor-pointer items-center gap-2 select-none">
                            <input id=${w}
                                   type="checkbox"
                                   name="authorization_proof"
                                   class="h-4 w-4 rounded border-field text-accent focus:ring-2 focus:ring-accent"
                                   .checked=${this._authorized}
                                   aria-required="true"
                                   aria-invalid=${s?"true":"false"}
                                   aria-describedby=${s?`${_} ${T}`:_}
                                   @change=${this._onAuthorize} />
                            <span class="text-sm font-medium text-brand">
                                ${this.context.t("Proof of Authorization")}
                                <span aria-hidden="true" class="text-danger">*</span>
                            </span>
                        </label>
                        <p id=${_} class="mt-1 text-sm text-muted" data-ach-mandate>${this._mandateText()}</p>
                        <p id=${T} class="hc-field-message text-danger">${s}</p>
                    </div>
                    ${this._vaultEnabled()?d`<hc-checkbox
                                  id-prefix=${o}
                                  name="braintree_ach_save"
                                  label=${this.context.t("Save for later use.")}
                                  .checked=${this._save}
                                  @value-change=${this._onSaveChange}
                              ></hc-checkbox>`:v}
                </div>
            </div>
        `}_textField(t,e,r,i){return d`<hc-text-input
            id-prefix=${o}
            name=${t}
            label=${e}
            .value=${r}
            .required=${!0}
            autocomplete=${i.numeric?"off":y(i.autocomplete)}
            inputmode=${y(i.numeric?"numeric":void 0)}
            ?no-spellcheck=${!0}
            .error=${this._shownError(t)}
            @value-change=${this._onChange}
            @value-blur=${this._onBlur}
        ></hc-text-input>`}updated(){this._ordering||this._report(),!(this._initQueued||!this.isConnected||this._status!=="idle")&&(this._initQueued=!0,queueMicrotask(()=>{this._initQueued=!1,this.isConnected&&this._status==="idle"&&this._init()}))}_report(){const t=this._firstError();t!==this._reported&&(this._reported=t,this.dispatchEvent(t===null?new CustomEvent("hyperion-payment:valid",{bubbles:!0,composed:!0,detail:{}}):new CustomEvent("hyperion-payment:invalid",{bubbles:!0,composed:!0,detail:{message:t}})))}async _init(){const t=++this._generation,e=()=>t!==this._generation||!this.isConnected;this._status="loading",this._alert=null;const r=this._config();let i,s;try{if(!r?.clientToken)throw new Error("missing Braintree client token");[s,i]=await Promise.all([P(this.context,r.clientToken),U(this.context,"us-bank-account")])}catch(a){if(e())return;console.error(`[hyperion-checkout] Braintree ACH could not be loaded: ${m(a)}`),this._status="error",this._alert=this.context.t("The secure payment form could not be loaded. Try again or choose another payment method.");return}if(!e()){N(this.context,r.clientToken,{paypal:!0});try{const a=await i.create({client:s});if(e()){a.teardown().catch(()=>{});return}this._instance=a,this._status="ready"}catch(a){if(e())return;this._status="error",console.error(`[hyperion-checkout] Braintree ACH is not available: ${m(a)}`),this.dispatchEvent(new CustomEvent("hyperion-payment:error",{bubbles:!0,composed:!0,detail:{message:"",fatal:!0}}))}}}async _teardown(){const t=this._instance;if(this._instance=null,!!t)try{await t.teardown()}catch(e){console.error(`[hyperion-checkout] Braintree ACH teardown failed: ${m(e)}`)}}_onChange(t){t.stopPropagation();const e=t.detail.name;e in this._values&&(this._values={...this._values,[e]:String(t.detail.value??"")})}_onBlur(t){const e=t.detail?.name;e&&(this._touched=new Set([...this._touched,e]))}_onAuthorize(t){this._authorized=t.target.checked,this._touched=new Set([...this._touched,"authorized"])}_onSaveChange(t){this._save=t.detail.checked}async validate(){this._touched=new Set(this._fields()),await this.updateComplete;const t=this._firstError();return t!==null&&this._billingInUs()&&this.querySelector('[aria-invalid="true"]')?.focus(),t===null}async getPaymentData(){const t=this._config(),e=this._firstError();if(e!==null)throw p(e,"incomplete");const r=this._instance;if(!t||!r||this._status!=="ready")throw p(this.context.t("The payment form is still loading. Please wait a moment and try again."),"incomplete");const i=this._services.quote().billingAddress,s=this._values,[a="",f]=i?.street??[],A={routingNumber:u(s.routing)??"",accountNumber:u(s.account)??"",accountType:s.accountType,ownershipType:s.ownershipType,...s.ownershipType==="personal"?{firstName:s.firstName.trim(),lastName:s.lastName.trim()}:{businessName:s.businessName.trim()},billingAddress:{streetAddress:a,...f?{extendedAddress:f}:{},locality:i?.city??"",region:i?X(i)??"":"",postalCode:i?.postcode??""}},k=this._vaultEnabled()&&this._save;let g;try{g=(await r.tokenize({bankDetails:A,mandateText:this._mandateText()})).nonce}catch(C){throw M(C,E=>this.context.t(E))}this._ordering=!0,this._values={...this._values,account:""},this._authorized=!1;const b=await N(this.context,t.clientToken,{paypal:!0});return{additional_data:{payment_method_nonce:g,...b?{device_data:b}:{},...this._vaultEnabled()?{is_active_payment_token_enabler:k}:{}}}}orderFailed(){this._ordering=!1,this._touched=new Set,D(this,()=>this._alert,null,t=>{this._alert=t}),this.requestUpdate()}}h([l()],c.prototype,"_status");h([l()],c.prototype,"_alert");h([l()],c.prototype,"_values");h([l()],c.prototype,"_authorized");h([l()],c.prototype,"_save");h([l()],c.prototype,"_touched");customElements.get("hc-payment-braintree-ach")||customElements.define("hc-payment-braintree-ach",c);export{c as PaymentBraintreeAch,u as bankDigits,L as buildMandateText,K as isAccountNumber,H as isRoutingNumber};
//# sourceMappingURL=payment-braintree-ach-NrX6N5uN.js.map
