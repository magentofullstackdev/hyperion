const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./captcha-field-BeKT7OpQ.js","./checkout-B7LRccfv.js","./checkout-Bhq5tvtW.css","./slot-binding-DKNddvDB.js","./slots-yyIkmUm3.js","./slot-render-BAs9gDO9.js","./context-CZ3jzQJL.js","./load-script-DNHf_Ah2.js","./shipping-extension-host-DwfBkAFY.js","./call-CwkAu2n8.js","./request-filters-CH_EN6lJ.js","./delivery-mode-DNAndpIl.js","./payment-host-VzxOMkNA.js","./loading-overlay-CR7VzcDS.js","./checkout-gift-message-D7RbBovf.js","./checkout-agreements-bOXDm7gP.js","./hyperion-recaptcha-FamDuGSG.js","./address-fields-FMCfn5Eg.js","./runtime-C5x5XXAl.js","./login-action-z1-iBV69.js"])))=>i.map(i=>d[i]);
import{S as q,j as Jt,f as Qt,u as Zt,i as v,g as p,A as u,b as a,d as es,t as l,p as B,s as ts,a as Ue,c as ss,e as ge,r as is,h as rs,k as ns,_ as A,o as os,m as as,l as ls,n as re,q as cs,v as ds,E as wt,w as E,x as us,y as hs,z as ne,B as Ze,C as ps,D as _s,F as Ct,G as ms,H as gs,I as Ce,J as fs,K as j,L as St,M as C,N as bs,O as et,P as Be,Q as Se,R as Ve,T as ys,U as vs,V as tt,W as $s,X as xs,Y as D,Z as st,$ as it,a0 as ks,a1 as ws,a2 as Cs,a3 as Ss,a4 as As,a5 as Es,a6 as Ps,a7 as Hs,a8 as Fs,a9 as Rs,aa as Ts,ab as M,ac as Os,ad as Is,ae as qs,af as Bs,ag as Ns,ah as Ms,ai as Ls,aj as Ds,ak as Us,al as Vs,am as js,an as Ws,ao as Gs,ap as zs,aq as Ys,ar as Ks,as as Xs}from"./checkout-B7LRccfv.js";/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const Js=Symbol("SignalWatcherBrand"),Qs=new FinalizationRegistry((({watcher:i,signal:e})=>{i.unwatch(e)})),rt=new WeakMap;function x(i){return i[Js]===!0?(console.warn("SignalWatcher should not be applied to the same class more than once."),i):class extends i{constructor(){super(...arguments),this._$St=new q.State(0),this._$Si=!1,this._$So=!0,this._$Sh=new Set}_$Sl(){if(this._$Su!==void 0)return;this._$Sv=new q.Computed((()=>{this._$St.get(),super.performUpdate()}));const e=this._$Su=new q.subtle.Watcher((function(){const t=rt.get(this);t!==void 0&&(t._$Si===!1&&t.requestUpdate(),this.watch())}));rt.set(e,this),Qs.register(this,{watcher:e,signal:this._$Sv}),e.watch(this._$Sv)}_$Sp(){this._$Su!==void 0&&(this._$Su.unwatch(this._$Sv),this._$Sv=void 0,this._$Su=void 0)}performUpdate(){this.isUpdatePending&&(this._$Sl(),this._$Si=!0,this._$St.set(this._$St.get()+1),this._$Si=!1,this._$Sv.get())}update(e){try{this._$So?(this._$So=!1,super.update(e)):this._$Sh.forEach((t=>t.commit()))}finally{this.isUpdatePending=!1,this._$Sh.clear()}}requestUpdate(e,t,r){this._$So=!0,super.requestUpdate(e,t,r)}connectedCallback(){super.connectedCallback(),this.requestUpdate()}disconnectedCallback(){super.disconnectedCallback(),queueMicrotask((()=>{this.isConnected===!1&&this._$Sp()}))}_(e){this._$Sh.add(e);const t=this._$So;this.requestUpdate(),this._$So=t}m(e){this._$Sh.delete(e)}}}/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const At={ATTRIBUTE:1,CHILD:2},je=i=>(...e)=>({_$litDirective$:i,values:e});let We=class{constructor(e){}get _$AU(){return this._$AM._$AU}_$AT(e,t,r){this._$Ct=e,this._$AM=t,this._$Ci=r}_$AS(e,t){return this.update(e,t)}update(e,t){return this.render(...t)}};/**
 * @license
 * Copyright 2020 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const{I:Zs}=Jt,nt=i=>i,ot=()=>document.createComment(""),Y=(i,e,t)=>{const r=i._$AA.parentNode,s=e===void 0?i._$AB:e._$AA;if(t===void 0){const n=r.insertBefore(ot(),s),o=r.insertBefore(ot(),s);t=new Zs(n,o,i,i.options)}else{const n=t._$AB.nextSibling,o=t._$AM,d=o!==i;if(d){let c;t._$AQ?.(i),t._$AM=i,t._$AP!==void 0&&(c=i._$AU)!==o._$AU&&t._$AP(c)}if(n!==s||d){let c=t._$AA;for(;c!==n;){const _=nt(c).nextSibling;nt(r).insertBefore(c,s),c=_}}}return t},L=(i,e,t=i)=>(i._$AI(e,t),i),ei={},Et=(i,e=ei)=>i._$AH=e,ti=i=>i._$AH,Ae=i=>{i._$AR(),i._$AA.remove()};/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */q.State;q.Computed;/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const si={attribute:!0,type:String,converter:Zt,reflect:!1,hasChanged:Qt},ii=(i=si,e,t)=>{const{kind:r,metadata:s}=t;let n=globalThis.litPropertyMetadata.get(s);if(n===void 0&&globalThis.litPropertyMetadata.set(s,n=new Map),r==="setter"&&((i=Object.create(i)).wrapped=!0),n.set(t.name,i),r==="accessor"){const{name:o}=t;return{set(d){const c=e.get.call(this);e.set.call(this,d),this.requestUpdate(o,c,i,!0,d)},init(d){return d!==void 0&&this.C(o,void 0,i,d),d}}}if(r==="setter"){const{name:o}=t;return function(d){const c=this[o];e.call(this,d),this.requestUpdate(o,c,i,!0,d)}}throw Error("Unsupported decorator location: "+r)};function h(i){return(e,t)=>typeof t=="object"?ii(i,e,t):((r,s,n)=>{const o=s.hasOwnProperty(n);return s.constructor.createProperty(n,r),o?Object.getOwnPropertyDescriptor(s,n):void 0})(i,e,t)}/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */function P(i){return h({...i,state:!0,attribute:!1})}var ri=Object.defineProperty,ni=(i,e,t,r)=>{for(var s=void 0,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&ri(e,t,s),s};const oi=new Set(["order","coupon","contact"]);function at(){const i=B();return i?.hyperion?.cartUrl??i?.cartUrl??""}class Pt extends x(v){constructor(){super(...arguments),this.section="order",this._shown=null,this._waiting=!1,this._waitTimer=null,this._retry=()=>{this._waiting||this._status()?.retry?.()},this._reload=()=>{window.location.reload()}}createRenderRoot(){return this}disconnectedCallback(){super.disconnectedCallback(),this._endWait()}_status(){return p().sectionStatus.get()[this.section]??null}willUpdate(){const e=this._status();if(e===this._shown)return;this._endWait();const t=e?.retryAt===void 0?0:e.retryAt-Date.now();t>0&&(this._waiting=!0,this._waitTimer=setTimeout(()=>{this._waitTimer=null,this._waiting=!1,this.requestUpdate()},t))}render(){const e=this._status();return e===null?u:a`
            <div role=${e.source==="action"?"alert":"status"}
                 tabindex="-1"
                 data-section-status
                 data-kind=${e.kind}
                 class="rounded-md border border-danger/40 bg-danger/5 p-3 flex flex-wrap items-start gap-x-3 gap-y-2 outline-none focus-visible:ring-2 focus-visible:ring-danger">
                <p class="flex-1 text-sm text-error-strong">${e.message}</p>
                ${this._renderAction(e)}
            </div>
        `}updated(){const e=this._status(),t=e!==null&&e!==this._shown;if(this._shown=e,t&&e.source==="action"&&oi.has(this.section)){const r=()=>{this.querySelector("[data-section-status]")?.focus()};this.closest("[inert]")!==null?setTimeout(r,0):r()}}_renderAction(e){if(e.kind==="quote-gone")return a`<a href=${at()}
                           data-section-status-action
                           class="text-sm font-medium text-error-strong underline"
                           @click=${es}>${l("Hyperion_Checkout::return_to_cart")}</a>`;if(e.kind==="stock")return a`<a href=${at()}
                           data-section-status-action
                           class="text-sm font-medium text-error-strong underline">${l("Hyperion_Checkout::error_stock_link")}</a>`;if(e.kind==="blocked")return a`<button type="button"
                                data-section-status-action
                                class="text-sm font-medium text-error-strong underline"
                                @click=${this._reload}>${l("Hyperion_Checkout::reload_page")}</button>`;if(!e.retry)return u;const t=e.kind==="order-unknown"?l("Hyperion_Checkout::check_again"):l("Hyperion_Checkout::retry");return a`<button type="button"
                            data-section-status-action
                            class="text-sm font-medium text-error-strong underline aria-disabled:opacity-50 aria-disabled:no-underline"
                            aria-disabled=${this._waiting?"true":"false"}
                            @click=${this._retry}>${t}</button>`}_endWait(){this._waitTimer!==null&&clearTimeout(this._waitTimer),this._waitTimer=null,this._waiting=!1}}ni([h({type:String})],Pt.prototype,"section");customElements.get("hc-section-status")||customElements.define("hc-section-status",Pt);/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const ai=je(class extends We{constructor(){super(...arguments),this.key=u}render(i,e){return this.key=i,e}update(i,[e,t]){return e!==this.key&&(Et(i),this.key=e),t}}),Ht=new q.State(!1);let lt=null;function li(){return Ht.get()||customElements.get("hc-captcha")!==void 0}function ci(){lt??=A(()=>import("./captcha-field-BeKT7OpQ.js"),__vite__mapDeps([0,1,2]),import.meta.url).then(()=>{Ht.set(!0)}).catch(i=>{lt=null,console.error("[hyperion-checkout] the CAPTCHA field failed to load",i)})}const Ft=["pointerdown","keydown","touchstart"];let Rt=!1;const fe=new Set;function di(){for(const i of Ft)document.addEventListener(i,Tt,{capture:!0,passive:!0})}function Tt(){Rt=!0;for(const e of Ft)document.removeEventListener(e,Tt,!0);const i=Array.from(fe);fe.clear(),i.forEach(e=>e())}function ui(i){return Rt?(i(),()=>{}):(fe.add(i),()=>{fe.delete(i)})}di();class Ge extends x(v){constructor(){super(...arguments),this._detachField=null,this._attachedField=null,this._cancelMount=null,this._mounted=null,this._onAnswer=e=>{const{detail:t}=e;ts(this.formId,t.value),t.value!==""&&Ue(this.formId,null)}}createRenderRoot(){return this}disconnectedCallback(){super.disconnectedCallback(),this._releaseField(),this._releaseCheckbox()}render(){const e=ss(p(),this.formId),t=B()?.hyperion?.captcha?.refreshUrl??"",r=this._checkboxAction();if(e?.isRequired!==!0&&r===null)return u;const s=e?.isRequired===!0&&li();return e?.isRequired===!0&&!s&&ci(),a`
            <div class="space-y-3">
                ${e!==null&&s?a`
                    <hc-captcha form-id=${this.formId}
                                refresh-url=${t}
                                image-width=${e.imageWidth}
                                image-height=${e.imageHeight}
                                ?case-sensitive=${e.isCaseSensitive}
                                required
                                label=${l("Hyperion_Checkout::captcha_label")}
                                reload-label=${l("Hyperion_Checkout::captcha_reload")}
                                case-note=${l("Hyperion_Checkout::captcha_case_note")}
                                error=${ge(this.formId)??""}
                                @hyperion:captcha-change=${this._onAnswer}></hc-captcha>
                `:u}
                ${r!==null?ai(r,a`
                    <div class="min-h-[78px]" data-hc-recaptcha-checkbox=${r}></div>
                `):u}
            </div>
        `}updated(){this._syncField(),this._syncCheckbox()}_checkboxAction(){const e=this.recaptchaAction();return e!==null&&is(e)?.type==="v2-checkbox"?e:null}_syncField(){const e=this.querySelector("hc-captcha");e!==this._attachedField&&(this._releaseField(),e!==null&&(this._attachedField=e,this._detachField=rs(this.formId,{refresh:()=>e.refresh(),focus:()=>e.focus()})))}_releaseField(){this._detachField?.(),this._detachField=null,this._attachedField=null}_syncCheckbox(){const e=this.querySelector("[data-hc-recaptcha-checkbox]"),t=e===null?null:this._checkboxAction();this._mounted!==null&&(this._mounted.host!==e||this._mounted.action!==t)&&this._releaseCheckbox(),!(e===null||t===null||this._mounted!==null)&&(this._mounted={action:t,host:e},this._cancelMount=ui(()=>{this._cancelMount=null,as(t,e).catch(r=>{console.warn("[hyperion-checkout] reCAPTCHA",r)})}))}_releaseCheckbox(){this._cancelMount?.(),this._cancelMount=null,this._mounted!==null&&(ns(this._mounted.action,this._mounted.host),this._mounted=null)}}class hi extends Ge{constructor(){super(...arguments),this.formId="user_login"}recaptchaAction(){return"customer_login"}}class pi extends Ge{constructor(){super(...arguments),this.formId="sales_rule_coupon_request"}recaptchaAction(){return"coupon_code"}}class _i extends Ge{constructor(){super(...arguments),this.formId="payment_processing_request"}recaptchaAction(){return os(p())}}customElements.get("hc-login-captcha")||customElements.define("hc-login-captcha",hi);customElements.get("hc-coupon-captcha")||customElements.define("hc-coupon-captcha",pi);customElements.get("hc-order-captcha")||customElements.define("hc-order-captcha",_i);/**
 * @license
 * Copyright 2018 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const R=i=>i??u;let ct=0;function ye(){return ct+=1,`hc-f${ct}`}function W(i,e){return e===""?i:`${i}-${e}`}var mi=Object.defineProperty,k=(i,e,t,r)=>{for(var s=void 0,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&mi(e,t,s),s};function K(i){return i===""?void 0:i}class $ extends v{constructor(){super(...arguments),this.label="",this.name="",this.value="",this.type="text",this.placeholder="",this.autocomplete="",this.required=!1,this.error="",this.warning="",this.hint="",this.inputmode="",this.idPrefix="",this.capitalize="",this.noSpellcheck=!1,this.enterHint="",this.announce=!1,this._ownIdPrefix=null,this._composing=!1}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-field")}get controlId(){return this.idPrefix!==""?W(this.idPrefix,this.name):(this._ownIdPrefix??=ye(),W(this._ownIdPrefix,this.name))}render(){const e=this.controlId,t=`${e}-msg`,r=this.error||this.warning||this.hint,s=this.error?"error":this.warning?"warning":"hint";return a`
            <label for=${e} class="hc-field-label text-brand">
                ${this.label}
                ${this.required?a`<span aria-hidden="true" class="text-danger">*</span>`:u}
            </label>
            <input
                id=${e}
                name=${this.name}
                type=${this.type}
                class="hc-field-control ${this.error?"border-danger":"border-field"} bg-surface text-brand placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
                .value=${this.value}
                placeholder=${R(K(this.placeholder))}
                autocomplete=${R(K(this.autocomplete))}
                inputmode=${R(K(this.inputmode))}
                autocapitalize=${R(K(this.capitalize))}
                spellcheck=${R(this.noSpellcheck?"false":void 0)}
                enterkeyhint=${R(K(this.enterHint))}
                ?required=${this.required}
                aria-required=${this.required?"true":"false"}
                aria-invalid=${this.error?"true":"false"}
                aria-describedby=${R(r?t:void 0)}
                @input=${this._onInput}
                @change=${this._onChange}
                @compositionstart=${this._onCompositionStart}
                @compositionend=${this._onCompositionEnd}
                @blur=${this._onBlur}
            />
            <p id=${t}
               role=${R(this.announce?"alert":void 0)}
               data-tone=${s}
               class="hc-field-message ${this.error?"text-danger":this.warning?"text-warning-strong":"text-muted"}">${r}</p>
        `}_commit(e){e!==this.value&&(this.value=e,this.dispatchEvent(new CustomEvent("value-change",{detail:{value:e,name:this.name},bubbles:!0,composed:!0})))}_onInput(e){this._composing||e.isComposing===!0||this._commit(e.target.value)}_onChange(e){this._composing||this._commit(e.target.value)}_onCompositionStart(){this._composing=!0}_onCompositionEnd(e){this._composing=!1,this._commit(e.target.value)}_onBlur(e){this._composing=!1,this._commit(e.target.value),this.dispatchEvent(new CustomEvent("value-blur",{detail:{value:this.value,name:this.name},bubbles:!0,composed:!0}))}}k([h({type:String})],$.prototype,"label");k([h({type:String})],$.prototype,"name");k([h({type:String})],$.prototype,"value");k([h({type:String})],$.prototype,"type");k([h({type:String})],$.prototype,"placeholder");k([h({type:String})],$.prototype,"autocomplete");k([h({type:Boolean,reflect:!0})],$.prototype,"required");k([h({type:String})],$.prototype,"error");k([h({type:String})],$.prototype,"warning");k([h({type:String})],$.prototype,"hint");k([h({type:String})],$.prototype,"inputmode");k([h({type:String,attribute:"id-prefix"})],$.prototype,"idPrefix");k([h({type:String})],$.prototype,"capitalize");k([h({type:Boolean,attribute:"no-spellcheck"})],$.prototype,"noSpellcheck");k([h({type:String,attribute:"enter-hint"})],$.prototype,"enterHint");k([h({type:Boolean})],$.prototype,"announce");customElements.get("hc-text-input")||customElements.define("hc-text-input",$);var gi=Object.defineProperty,U=(i,e,t,r)=>{for(var s=void 0,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&gi(e,t,s),s};class N extends v{constructor(){super(...arguments),this.variant="primary",this.disabled=!1,this.softDisabled=!1,this.loading=!1,this.type="button",this.label="",this.describedBy=""}createRenderRoot(){return this}render(){const e="inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-accent",t=this.softDisabled&&!this.disabled&&!this.loading,r={primary:t?"bg-muted text-on-accent":"bg-accent text-on-accent hover:bg-accent/90",secondary:"bg-surface-raised text-brand border border-solid border-subtle hover:bg-subtle",ghost:"bg-transparent text-accent hover:underline"};let s="";this.loading?s="cursor-wait":this.disabled&&(s="opacity-50 cursor-not-allowed");const n=!this.disabled&&(t||this.loading);return a`
            <button
                type=${this.type}
                ?disabled=${this.disabled}
                aria-disabled=${n?"true":u}
                aria-busy=${this.loading?"true":u}
                aria-describedby=${this.describedBy!==""?this.describedBy:u}
                class="${e} ${r[this.variant]} ${s}"
                @click=${this._onClick}
            >
                ${this.loading?a`<span class="inline-block w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin"></span>`:null}
                ${this.label}
            </button>
        `}_onClick(e){(this.disabled||this.loading)&&(e.preventDefault(),e.stopPropagation())}}U([h({type:String})],N.prototype,"variant");U([h({type:Boolean})],N.prototype,"disabled");U([h({type:Boolean})],N.prototype,"softDisabled");U([h({type:Boolean})],N.prototype,"loading");U([h({type:String})],N.prototype,"type");U([h({type:String})],N.prototype,"label");U([h({type:String,attribute:"described-by"})],N.prototype,"describedBy");customElements.get("hc-button")||customElements.define("hc-button",N);var fi=Object.defineProperty,ve=(i,e,t,r)=>{for(var s=void 0,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&fi(e,t,s),s};class J extends v{constructor(){super(...arguments),this.label="",this.name="",this.checked=!1,this.idPrefix="",this._ownIdPrefix=null}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-field")}get controlId(){return this.idPrefix!==""?W(this.idPrefix,this.name):(this._ownIdPrefix??=ye(),W(this._ownIdPrefix,this.name))}render(){const e=this.controlId;return a`
            <label for=${e} class="flex min-h-6 w-fit items-center gap-2 cursor-pointer select-none">
                <input
                    id=${e}
                    type="checkbox"
                    name=${this.name}
                    class="h-4 w-4 rounded border-field text-accent focus:ring-2 focus:ring-accent"
                    .checked=${this.checked}
                    @change=${this._onChange}
                />
                <span class="text-sm text-brand">${this.label}</span>
            </label>
        `}_onChange(e){const t=e.target;this.checked=t.checked,this.dispatchEvent(new CustomEvent("value-change",{detail:{checked:t.checked,name:this.name},bubbles:!0,composed:!0}))}}ve([h({type:String})],J.prototype,"label");ve([h({type:String})],J.prototype,"name");ve([h({type:Boolean})],J.prototype,"checked");ve([h({type:String,attribute:"id-prefix"})],J.prototype,"idPrefix");customElements.get("hc-checkbox")||customElements.define("hc-checkbox",J);var bi=Object.defineProperty,yi=Object.getOwnPropertyDescriptor,Ot=i=>{throw TypeError(i)},$e=(i,e,t,r)=>{for(var s=yi(e,t),n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&bi(e,t,s),s},It=(i,e,t)=>e.has(i)||Ot("Cannot "+t),ee=(i,e,t)=>(It(i,e,"read from private field"),t?t.call(i):e.get(i)),te=(i,e,t)=>e.has(i)?Ot("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(i):e.set(i,t),se=(i,e,t,r)=>(It(i,e,"write to private field"),e.set(i,t),t),oe,ae,le,ce;const vi=800;function Ee(){return B()?.hyperion?.guestCheckoutLoginEnabled!==!1}function $i(){const i=B(),e=i?.hyperion?.forgotPasswordUrl||i?.forgotPasswordUrl||"";return e===""?null:ds(e)}function dt(){const i=B()?.persistenceConfig;return{visible:i?.isRememberMeCheckboxVisible===!0,checked:i?.isRememberMeCheckboxChecked===!0}}const ut="hc-login-form",Pe="user_login";class Q extends x(v){constructor(){super(...arguments),te(this,oe,!1),te(this,ae,!1),te(this,le,!1),te(this,ce,null),this._request=null,this._requestedValue=null,this._checkAfterTyping=ls(e=>{this._checkAvailability(e)},vi)}get _checking(){return ee(this,oe)}set _checking(e){se(this,oe,e)}get _loginOpen(){return ee(this,ae)}set _loginOpen(e){se(this,ae,e)}get _loginBusy(){return ee(this,le)}set _loginBusy(e){se(this,le,e)}get _rememberMe(){return ee(this,ce)}set _rememberMe(e){se(this,ce,e)}connectedCallback(){super.connectedCallback(),this.classList.add("hc-host")}disconnectedCallback(){super.disconnectedCallback(),this._dropPendingCheck(),this._loginBusy=!1}updated(){if(!this._loginBusy)return;const e=p().loginError.get()!==null;(e||ge(Pe)!==null)&&queueMicrotask(()=>this._endFailedLogin(e))}_endFailedLogin(e){this._loginBusy&&(this._loginBusy=!1,e&&(p().password.set(""),this.updateComplete.then(()=>{this.querySelector('input[name="password"]')?.focus({preventScroll:!0})})))}createRenderRoot(){return this}render(){const e=p(),t=e.email.get(),r=e.emailExists.get(),s=e.loginError.get();ge(Pe);const o=e.fieldErrors.get().email??"",d=Ee(),c=d&&r===!0;return a`
            <div data-hyperion-email-step>
                <hc-text-input
                    label=${l("Hyperion_Checkout::email_label")}
                    name="email"
                    type="email"
                    id-prefix="hc-contact"
                    autocomplete="email"
                    inputmode="email"
                    capitalize="none"
                    enter-hint="next"
                    .noSpellcheck=${!0}
                    .value=${t}
                    .required=${!0}
                    .error=${o}
                    .hint=${this._checking?l("Hyperion_Checkout::checking_email"):""}
                    placeholder=${l("Hyperion_Checkout::email_placeholder")}
                    @value-change=${this._onEmailInput}
                    @value-blur=${this._onEmailBlur}
                ></hc-text-input>
                ${d?a`
                          <p class="hc-reserved-line text-brand" aria-live="polite" data-hyperion-login-slot>
                              ${c?a`
                                        <span>${l("Hyperion_Checkout::email_account_found")}</span>
                                        <button type="button"
                                                class="font-medium text-accent underline underline-offset-2 hover:no-underline focus:outline-none focus:ring-2 focus:ring-accent"
                                                aria-expanded=${this._loginOpen?"true":"false"}
                                                aria-controls=${ut}
                                                data-hyperion-login-open
                                                @click=${this._onLoginToggle}>
                                            ${l("Hyperion_Checkout::login_open")}
                                        </button>
                                    `:u}
                          </p>
                      `:u}
                ${c&&this._loginOpen?this._renderPasswordForm(s):u}
                <hc-section-status section="contact"></hc-section-status>
            </div>
        `}_renderPasswordForm(e){const t=p(),r=$i();return a`
            <form id=${ut}
                  class="mt-3 rounded-lg border border-subtle bg-surface-raised p-3"
                  aria-label=${l("Hyperion_Checkout::login_aria_label")}
                  aria-busy=${this._loginBusy?"true":"false"}
                  novalidate
                  data-hyperion-login-form
                  @submit=${this._onLoginSubmit}>
                <p class="mb-3 text-sm text-brand">
                    ${l("Hyperion_Checkout::email_existing_account")}
                </p>
                <hc-text-input
                    label=${l("Hyperion_Checkout::password_label")}
                    name="password"
                    type="password"
                    id-prefix="hc-login"
                    autocomplete="current-password"
                    enter-hint="go"
                    .announce=${!0}
                    .value=${t.password.get()}
                    .required=${!0}
                    .error=${e??""}
                    @value-change=${this._onPasswordInput}
                ></hc-text-input>
                ${this._renderRememberMe()}
                <div data-hyperion-login-captcha><hc-login-captcha></hc-login-captcha></div>
                <div class="mt-3 flex flex-wrap items-center gap-2">
                    <hc-button variant="primary"
                               type="submit"
                               .label=${l("Hyperion_Checkout::login_button")}
                               .loading=${this._loginBusy}></hc-button>
                    <hc-button variant="ghost"
                               .label=${l("Hyperion_Checkout::continue_as_guest")}
                               .disabled=${this._loginBusy}
                               @click=${this._onContinueAsGuestClick}></hc-button>
                    ${r!==null?a`<a href=${r}
                                  class="ml-auto text-sm font-medium text-accent hover:underline"
                                  data-hyperion-forgot-password>${l("Hyperion_Checkout::forgot_password")}</a>`:u}
                </div>
            </form>
        `}_renderRememberMe(){const e=dt();return e.visible?a`
            <div class="mt-3" data-hyperion-login-remember>
                <hc-checkbox name="persistent_remember_me"
                             id-prefix="hc-login"
                             label=${l("Hyperion_Checkout::login_remember_me")}
                             .checked=${this._rememberMe??e.checked}
                             @value-change=${this._onRememberMeChange}></hc-checkbox>
            </div>
        `:u}_onRememberMeChange(e){e.stopPropagation(),this._rememberMe=e.detail.checked}_onLoginToggle(){this._loginOpen=!this._loginOpen,this._loginOpen&&this.updateComplete.then(()=>{this.querySelector('input[name="password"]')?.focus({preventScroll:!0})})}_onEmailInput(e){const t=p(),r=t.email.get()!==e.detail.value;t.email.set(e.detail.value);const s=re(e.detail.value);if(s===null&&t.fieldErrors.get().email!==void 0){const n={...t.fieldErrors.get()};delete n.email,t.fieldErrors.set(n)}r&&this._onEmailValueChanged(e.detail.value,s===null)}_onEmailValueChanged(e,t){this._dropPendingCheck();const r=p();r.emailExists.set(!1),this._loginOpen=!1,r.password.get()!==""&&r.password.set(""),r.loginError.get()!==null&&r.loginError.set(null),t&&Ee()&&this._checkAfterTyping(e)}_dropPendingCheck(){this._checkAfterTyping.cancel(),this._request?.abort(),this._request=null,this._requestedValue=null,this._checking=!1}_checkAvailability(e){if(!Ee()||re(e)!==null)return;const t=p();if(t.email.get()!==e||this._requestedValue===e)return;this._request?.abort();const r=new AbortController;this._request=r,this._requestedValue=e,this._checking=!0,cs({customerEmail:e},{signal:r.signal}).then(s=>{r.signal.aborted||t.email.get()!==e||t.emailExists.set(!s)}).catch(()=>{this._request===r&&(this._requestedValue=null)}).finally(()=>{this._request===r&&(this._request=null,this._checking=!1)})}_onEmailBlur(e){const t=p(),r=re(e.detail.value);if(r){const s={...t.fieldErrors.get()};s.email=l(r),t.fieldErrors.set(s)}this._checkAfterTyping.cancel(),this._checkAvailability(e.detail.value)}_onPasswordInput(e){const t=p();t.password.set(e.detail.value),t.loginError.get()&&t.loginError.set(null)}_onLoginSubmit(e){if(e.preventDefault(),this._loginBusy)return;this._loginBusy=!0,p().loginError.set(null),Ue(Pe,null);const t=dt(),r=t.visible?{rememberMe:this._rememberMe??t.checked}:{};this.dispatchEvent(new CustomEvent("login-request",{detail:r,bubbles:!0,composed:!0}))}_onContinueAsGuestClick(){const e=p();this._loginOpen=!1,e.emailExists.set(!1),e.password.set(""),e.loginError.set(null)}}oe=new WeakMap;ae=new WeakMap;le=new WeakMap;ce=new WeakMap;$e([P()],Q.prototype,"_checking");$e([P()],Q.prototype,"_loginOpen");$e([P()],Q.prototype,"_loginBusy");$e([P()],Q.prototype,"_rememberMe");customElements.get("checkout-email")||customElements.define("checkout-email",Q);/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */class Ne extends We{constructor(e){if(super(e),this.it=u,e.type!==At.CHILD)throw Error(this.constructor.directiveName+"() can only be used in child bindings")}render(e){if(e===u||e==null)return this._t=void 0,this.it=e;if(e===wt)return e;if(typeof e!="string")throw Error(this.constructor.directiveName+"() called with a non-string value");if(e===this.it)return this._t;this.it=e;const t=[e];return t.raw=t,this._t={_$litType$:this.constructor.resultType,strings:t,values:[]}}}Ne.directiveName="unsafeHTML",Ne.resultType=1;const xi=je(Ne),ki=["p","br","strong","em","b","i","u","ul","ol","li","a","span","div","h1","h2","h3","h4","h5","h6"],wi=["href","title","rel","target"],Ci=["http:","https:","mailto:","tel:"],qt=new Set(["script","style","template","noscript","iframe","object","embed","svg","math","textarea","title","head"]);function Bt(i){const e=new DOMParser().parseFromString(`<div>${i}</div>`,"text/html");return{doc:e,root:e.body.firstElementChild}}function Si(i,e){try{return e.has(new URL(i,window.location.origin).protocol)}catch{return!1}}function Ai(i,e,t){for(const o of Array.from(i.attributes)){const d=o.name.toLowerCase();t.linkAttributes.has(d)&&e.setAttribute(d,o.value)}const r=e.getAttribute("href")??"";r&&!Si(r.trim(),t.linkProtocols)&&e.removeAttribute("href");const s=e.getAttribute("target");s!==null&&s!=="_blank"&&e.removeAttribute("target");const n=e.getAttribute("href")??"";(/^https?:/i.test(n)||e.getAttribute("target")==="_blank")&&e.setAttribute("rel","noopener noreferrer")}function Me(i,e,t,r){e.childNodes.forEach(s=>{if(s.nodeType===3){t.appendChild(i.createTextNode(s.textContent??""));return}if(s.nodeType!==1)return;const n=s,o=n.tagName.toLowerCase();if(qt.has(o))return;if(!r.tags.has(o)){Me(i,n,t,r);return}const d=i.createElement(o);o==="a"&&Ai(n,d,r),Me(i,n,d,r),t.appendChild(d)})}function Ei(i,e={}){const{doc:t,root:r}=Bt(String(i??""));if(!r)return"";const s=t.createElement("div");return Me(t,r,s,{tags:new Set(e.tags??ki),linkAttributes:new Set(e.linkAttributes??wi),linkProtocols:new Set(e.linkProtocols??Ci)}),s.innerHTML}function Pi(i){const{doc:e,root:t}=Bt(String(i??""));return t?(t.querySelectorAll(Array.from(qt).join(",")).forEach(r=>r.remove()),t.querySelectorAll("br").forEach(r=>r.replaceWith(e.createTextNode(", "))),(t.textContent??"").replace(/\s+/g," ").replace(/ ,/g,",").trim()):""}function Hi(i){return Ei(i)}class Fi extends HTMLElement{constructor(){super(...arguments),this.unbind=null}connectedCallback(){this.hidden=this.childElementCount===0,(B()?.hyperion?.extensions?.length??0)!==0&&A(()=>import("./slot-binding-DKNddvDB.js"),__vite__mapDeps([3,4,1,2,5,6,7]),import.meta.url).then(e=>{this.isConnected&&this.unbind===null&&(this.unbind=e.bindSlotOutlet(this))}).catch(e=>{console.error("[hyperion-checkout] a checkout slot could not be bound",e)})}disconnectedCallback(){this.unbind?.(),this.unbind=null}}customElements.get("hc-slot-outlet")||customElements.define("hc-slot-outlet",Fi);const G=new q.State(0);function Ri(){G.set(G.get()+1)}var Ti=Object.defineProperty,T=(i,e,t,r)=>{for(var s=void 0,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&Ti(e,t,s),s};class H extends v{constructor(){super(...arguments),this.label="",this.name="",this.value="",this.options=[],this.required=!1,this.error="",this.hint="",this.placeholder="",this.autocomplete="",this.idPrefix="",this._ownIdPrefix=null}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-field")}get controlId(){return this.idPrefix!==""?W(this.idPrefix,this.name):(this._ownIdPrefix??=ye(),W(this._ownIdPrefix,this.name))}render(){const e=this.controlId,t=`${e}-msg`,r=this.error||this.hint,s=this.options.findIndex(n=>!n.separator&&n.value===this.value);return a`
            <label for=${e} class="hc-field-label text-brand">
                ${this.label}
                ${this.required?a`<span aria-hidden="true" class="text-danger">*</span>`:u}
            </label>
            <select
                id=${e}
                name=${this.name}
                class="hc-field-control ${this.error?"border-danger":"border-field"} bg-surface text-brand focus:outline-none focus:ring-2 focus:ring-accent"
                autocomplete=${R(this.autocomplete===""?void 0:this.autocomplete)}
                ?required=${this.required}
                aria-required=${this.required?"true":"false"}
                aria-invalid=${this.error?"true":"false"}
                aria-describedby=${R(r?t:void 0)}
                @change=${this._onChange}
                @blur=${this._onBlur}
            >
                ${this.placeholder?a`<option value="" ?selected=${s===-1}>${this.placeholder}</option>`:u}
                ${this.options.map((n,o)=>n.separator?a`<option disabled>${n.label}</option>`:a`
                          <option value=${n.value} ?selected=${o===s}>
                              ${n.label}
                          </option>
                      `)}
            </select>
            <p id=${t}
               data-tone=${this.hint&&!this.error?"hint":"error"}
               class="hc-field-message ${this.hint&&!this.error?"text-muted":"text-danger"}">${r}</p>
        `}updated(){const e=this.querySelector("select");e===null||e.value===this.value||(e.value=this.value,e.value!==this.value&&this.placeholder&&(e.value=""))}_onChange(e){const t=e.target;t.value!==this.value&&(this.value=t.value,this.dispatchEvent(new CustomEvent("value-change",{detail:{value:t.value,name:this.name},bubbles:!0,composed:!0})))}_onBlur(){this.dispatchEvent(new CustomEvent("value-blur",{detail:{value:this.value,name:this.name},bubbles:!0,composed:!0}))}}T([h({type:String})],H.prototype,"label");T([h({type:String})],H.prototype,"name");T([h({type:String})],H.prototype,"value");T([h({type:Array})],H.prototype,"options");T([h({type:Boolean,reflect:!0})],H.prototype,"required");T([h({type:String})],H.prototype,"error");T([h({type:String})],H.prototype,"hint");T([h({type:String})],H.prototype,"placeholder");T([h({type:String})],H.prototype,"autocomplete");T([h({type:String,attribute:"id-prefix"})],H.prototype,"idPrefix");customElements.get("hc-select-input")||customElements.define("hc-select-input",H);var Oi=Object.defineProperty,Ii=Object.getOwnPropertyDescriptor,Nt=i=>{throw TypeError(i)},z=(i,e,t,r)=>{for(var s=r>1?void 0:r?Ii(e,t):e,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=(r?o(e,t,s):o(s))||s);return r&&s&&Oi(e,t,s),s},Mt=(i,e,t)=>e.has(i)||Nt("Cannot "+t),He=(i,e,t)=>(Mt(i,e,"read from private field"),t?t.call(i):e.get(i)),Fe=(i,e,t)=>e.has(i)?Nt("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(i):e.set(i,t),Re=(i,e,t,r)=>(Mt(i,e,"write to private field"),e.set(i,t),t),de,ue,he;const Le=Ct;function ht(){const i=E().directoryData;if(!i||typeof i!="object")return[];const e=[];for(const[t,r]of Object.entries(i)){if(!r||typeof r!="object")continue;const s=r,n=typeof s.name=="string"?s.name:t;e.push({id:t,name:n,is_region_required:s.is_region_required===!0,is_region_visible:s.is_region_visible!==!1})}return e.sort((t,r)=>t.name.localeCompare(r.name)),e}const qi="─".repeat(10);function Bi(i){const e=i.map(r=>({value:r.id,label:r.name})),t=[];for(const r of E().hyperion?.topDestinations??[]){const s=i.find(n=>n.id===r);s&&!t.some(n=>n.value===r)&&t.push({value:s.id,label:s.name})}return t.length===0?e:[...t,{value:"",label:qi,separator:!0},...e]}function ie(i){return i===""?[]:ms(Le().directoryData,i)}function pt(i,e){return i.trim().toLocaleLowerCase()===e.trim().toLocaleLowerCase()}class V extends x(v){constructor(){super(...arguments),this.mode="shipping",this.value=null,this.showSaveInAddressBook=!1,Fe(this,de,{}),Fe(this,ue,{}),Fe(this,he,!1),this._validationBaseline=0}get _local(){return He(this,de)}set _local(e){Re(this,de,e)}get _touched(){return He(this,ue)}set _touched(e){Re(this,ue,e)}get _revealAll(){return He(this,he)}set _revealAll(e){Re(this,he,e)}createRenderRoot(){return this}willUpdate(e){e.has("value")&&this.value&&(this._local={...this.value}),(e.has("value")||e.has("showSaveInAddressBook"))&&this._initSaveInAddressBook(),!this._revealAll&&G.get()>this._validationBaseline&&(this._revealAll=!0)}connectedCallback(){super.connectedCallback(),this.classList.add("hc-host"),this._validationBaseline=G.get(),this.value&&Object.keys(this._local).length===0&&(this._local={...this.value});let e=!1;if(!this._local.country_id){const t=E().defaultCountryId;this._local={...this._local,country_id:t},e=!0}this._initSaveInAddressBook()&&(e=!0),e&&this._emit()}_initSaveInAddressBook(){if(typeof this._local.save_in_address_book=="boolean")return!1;const e=this._local.id!=null&&this._local.id!=="";return this._local={...this._local,save_in_address_book:this.showSaveInAddressBook&&!e},!0}get _idPrefix(){return`hc-${this.mode}`}_token(e){return`${this.mode} ${e}`}_lastTextField(e,t){return e.showVat?"vat_id":e.showFax!=="no"?"fax":e.showTelephone!=="no"?"telephone":t?"region":"city"}render(){const e=Le(),t=ht(),r=this._local.country_id??"",s=ie(r),n=t.find(S=>S.id===r),o=us(r,e),d=s.length>0,c=n?.is_region_required===!0,_=n?.is_region_visible!==!1,g=this._idPrefix,b=this._lastTextField(e,_&&!d),f=S=>S===b?"":"next",y=this._local.street??[],m=[];for(let S=0;S<e.streetLines;S++)m.push(y[S]??"");const w=hs();return a`
            <div class="hc-fields">
                ${this._renderNameField("prefix",w.prefix,"honorific-prefix")}
                <div class="hc-field-row hc-field-row-2">
                    <hc-text-input
                        label=${l("Hyperion_Checkout::firstname_label")}
                        name="firstname"
                        id-prefix=${g}
                        autocomplete=${this._token("given-name")}
                        capitalize="words"
                        enter-hint="next"
                        .value=${this._local.firstname??""}
                        .required=${!0}
                        .error=${this._errorFor("firstname",!0)}
                        @value-change=${this._onFieldChange}
                        @value-blur=${this._onBlur}
                    ></hc-text-input>
                    <hc-text-input
                        label=${l("Hyperion_Checkout::lastname_label")}
                        name="lastname"
                        id-prefix=${g}
                        autocomplete=${this._token("family-name")}
                        capitalize="words"
                        enter-hint="next"
                        .value=${this._local.lastname??""}
                        .required=${!0}
                        .error=${this._errorFor("lastname",!0)}
                        @value-change=${this._onFieldChange}
                        @value-blur=${this._onBlur}
                    ></hc-text-input>
                </div>
                ${this._renderNameField("middlename",w.middlename,"additional-name")}
                ${this._renderNameField("suffix",w.suffix,"honorific-suffix")}

                ${e.showCompany!=="no"?a`
                          <hc-text-input
                              label=${l("Hyperion_Checkout::company_label")}
                              name="company"
                              id-prefix=${g}
                              autocomplete=${this._token("organization")}
                              enter-hint="next"
                              .value=${this._local.company??""}
                              .required=${e.showCompany==="req"}
                              .error=${this._errorFor("company",e.showCompany==="req")}
                              @value-change=${this._onFieldChange}
                              @value-blur=${this._onBlur}
                          ></hc-text-input>
                      `:u}

                <hc-select-input
                    label=${l("Hyperion_Checkout::country_label")}
                    name="country_id"
                    id-prefix=${g}
                    autocomplete=${this._token("country")}
                    .options=${Bi(t)}
                    .value=${r}
                    .required=${!0}
                    .error=${this._errorFor("country_id",!0)}
                    @value-change=${this._onCountryChange}
                    @value-blur=${this._onBlur}
                ></hc-select-input>

                ${m.map((S,F)=>a`
                        <hc-text-input
                            label=${F===0?l("Hyperion_Checkout::street_label_primary"):l("Hyperion_Checkout::street_label_additional",{n:String(F+1)})}
                            name=${`street_${F}`}
                            id-prefix=${g}
                            autocomplete=${this._token(`address-line${F+1}`)}
                            enter-hint="next"
                            .value=${S}
                            .required=${F===0}
                            .error=${F===0?this._errorFor("street"):""}
                            @value-change=${this._onStreetChange}
                            @value-blur=${this._onBlur}
                            data-index=${F}
                        ></hc-text-input>
                    `)}

                <div class="hc-field-row hc-field-row-3">
                    <hc-text-input
                        label=${l("Hyperion_Checkout::postcode_label")}
                        name="postcode"
                        id-prefix=${g}
                        autocomplete=${this._token("postal-code")}
                        enter-hint="next"
                        .noSpellcheck=${!0}
                        .value=${this._local.postcode??""}
                        .required=${o}
                        .error=${this._errorFor("postcode",o)}
                        .warning=${this._warningFor("postcode")}
                        @value-change=${this._onFieldChange}
                        @value-blur=${this._onBlur}
                    ></hc-text-input>
                    <hc-text-input
                        label=${l("Hyperion_Checkout::city_label")}
                        name="city"
                        id-prefix=${g}
                        autocomplete=${this._token("address-level2")}
                        capitalize="words"
                        enter-hint=${f("city")}
                        .value=${this._local.city??""}
                        .required=${!0}
                        .error=${this._errorFor("city",!0)}
                        @value-change=${this._onFieldChange}
                        @value-blur=${this._onBlur}
                    ></hc-text-input>
                    ${this._renderRegion(s,c,_,e,f("region"))}
                </div>

                ${e.showTelephone!=="no"?a`
                          <hc-text-input
                              label=${l("Hyperion_Checkout::telephone_label")}
                              name="telephone"
                              type="tel"
                              id-prefix=${g}
                              autocomplete=${this._token("tel")}
                              inputmode="tel"
                              enter-hint=${f("telephone")}
                              .value=${this._local.telephone??""}
                              .required=${e.showTelephone==="req"}
                              .error=${this._errorFor("telephone",e.showTelephone==="req")}
                              @value-change=${this._onFieldChange}
                              @value-blur=${this._onBlur}
                          ></hc-text-input>
                      `:u}

                ${e.showFax!=="no"?a`
                          <hc-text-input
                              label=${l("Hyperion_Checkout::fax_label")}
                              name="fax"
                              type="tel"
                              id-prefix=${g}
                              inputmode="tel"
                              enter-hint=${f("fax")}
                              .value=${this._local.fax??""}
                              .required=${e.showFax==="req"}
                              .error=${this._errorFor("fax",e.showFax==="req")}
                              @value-change=${this._onFieldChange}
                              @value-blur=${this._onBlur}
                          ></hc-text-input>
                      `:u}

                ${e.showVat?a`
                          <hc-text-input
                              label=${l("Hyperion_Checkout::vat_label")}
                              name="vat_id"
                              id-prefix=${g}
                              .noSpellcheck=${!0}
                              .value=${this._local.vat_id??""}
                              @value-change=${this._onFieldChange}
                          ></hc-text-input>
                      `:u}

                ${ne.get()?.render(this._declaredFieldsHost())??u}

                ${this.showSaveInAddressBook?a`
                          <hc-checkbox
                              name="save_in_address_book"
                              id-prefix=${g}
                              label=${l("Hyperion_Checkout::save_in_address_book")}
                              .checked=${this._local.save_in_address_book===!0}
                              @value-change=${this._onSaveToggle}
                          ></hc-checkbox>
                      `:u}
            </div>
        `}_renderRegion(e,t,r,s,n){if(!r)return a`<div class="hc-field-placeholder" aria-hidden="true" data-hyperion-region-placeholder></div>`;const o=this._regionError(s);return e.length>0?a`
                <hc-select-input
                    label=${l("Hyperion_Checkout::region_label")}
                    name="region_id"
                    id-prefix=${this._idPrefix}
                    autocomplete=${this._token("address-level1")}
                    placeholder=${l("Hyperion_Checkout::region_placeholder")}
                    .options=${e.map(d=>({value:String(d.id),label:d.name}))}
                    .value=${this._local.region_id==null?"":String(this._local.region_id)}
                    .required=${t}
                    .error=${o}
                    @value-change=${this._onRegionSelectChange}
                    @value-blur=${this._onBlur}
                ></hc-select-input>
            `:a`
            <hc-text-input
                label=${l("Hyperion_Checkout::region_label")}
                name="region"
                id-prefix=${this._idPrefix}
                autocomplete=${this._token("address-level1")}
                enter-hint=${n}
                .value=${this._regionText()}
                .required=${t}
                .error=${o}
                @value-change=${this._onFieldChange}
                @value-blur=${this._onBlur}
            ></hc-text-input>
        `}_regionText(){const e=this._local.region;return typeof e=="string"?e:Ze(this._local)}_renderNameField(e,t,r){if(t.show==="no")return u;const s=t.show==="req",n=l(`Hyperion_Checkout::${e}_label`),o=this._local[e]??"",d=t.options??[];if(d.length>0){const c=d.includes(o)||o===""?d:[o,...d];return a`
                <div class="md:max-w-xs">
                    <hc-select-input
                        label=${n}
                        name=${e}
                        id-prefix=${this._idPrefix}
                        autocomplete=${this._token(r)}
                        placeholder=${l("Hyperion_Checkout::name_option_placeholder")}
                        .options=${c.map(_=>({value:_,label:_}))}
                        .value=${o}
                        .required=${s}
                        .error=${this._errorFor(e,s)}
                        @value-change=${this._onNameSelectChange}
                        @value-blur=${this._onBlur}
                    ></hc-select-input>
                </div>
            `}return a`
            <div class=${e==="middlename"?"":"md:max-w-xs"}>
                <hc-text-input
                    label=${n}
                    name=${e}
                    id-prefix=${this._idPrefix}
                    autocomplete=${this._token(r)}
                    capitalize=${e==="middlename"?"words":""}
                    enter-hint="next"
                    .value=${o}
                    .required=${s}
                    .error=${this._errorFor(e,s)}
                    @value-change=${this._onFieldChange}
                    @value-blur=${this._onBlur}
                ></hc-text-input>
            </div>
        `}_onNameSelectChange(e){this._touched={...this._touched,[e.detail.name]:!0},this._onFieldChange(e)}_declaredFieldsHost(){const e=this;return{mode:this.mode,idPrefix:this._idPrefix,get address(){return e._local},isTouched:t=>this._revealAll||this._touched[t]===!0,touch:t=>{this._touched[t]!==!0&&(this._touched={...this._touched,[t]:!0})},change:t=>{this._local=t,this._emit()}}}_errorFor(e,t=!1){if(!(this._revealAll||this._touched[e]===!0))return"";if(e==="street"){const n=this._local.street??[];return!n[0]||n[0].trim().length===0?l("Hyperion_Checkout::validation_required"):""}if(!t)return"";const s=this._local[e];return s==null?l("Hyperion_Checkout::validation_required"):typeof s=="string"&&s.trim().length===0?l("Hyperion_Checkout::validation_required"):""}_warningFor(e){if(e!=="postcode"||!(this._revealAll||this._touched[e]===!0))return"";const r=ps(this._local.postcode,this._local.country_id??"",Le());return r===null?"":l("Hyperion_Checkout::validation_postcode",{example:r.examples.join(", ")})}_onFieldChange(e){this._local={...this._local,[e.detail.name]:e.detail.value},this._emit()}_onStreetChange(e){const r=e.target.getAttribute("data-index"),s=r?Number(r):0,n=[...this._local.street??[]];for(;n.length<s+1;)n.push("");n[s]=e.detail.value,this._local={...this._local,street:n},this._emit()}_regionError(e){return(this._revealAll||this._touched.region_id===!0||this._touched.region===!0)&&_s(this._local,e)?l("Hyperion_Checkout::validation_required"):""}_onCountryChange(e){const t=e.detail.value,r=this._local.country_id??"";if(t===r)return;const n=ht().find(_=>_.id===t)?.is_region_visible!==!1&&ie(r).length===0?Ze(this._local):"",o=ie(t);let d=null,c=null;if(n!=="")if(o.length===0)c=n;else{const _=o.find(g=>pt(g.name,n)||g.code!==""&&pt(g.code,n));_&&(d=String(_.id),c={region:_.name,region_code:_.code,region_id:Number(_.id)})}this._touched={...this._touched,country_id:!0},this._local={...this._local,country_id:t,region_id:d,region:c},this._emit()}_onRegionSelectChange(e){const r=ie(this._local.country_id??"").find(s=>String(s.id)===e.detail.value);this._touched={...this._touched,region_id:!0},this._local={...this._local,region_id:e.detail.value,region:r?{region:r.name,region_code:r.code,region_id:Number(r.id)}:null},this._emit()}_onBlur(e){const t=e.detail.name.startsWith("street_")?"street":e.detail.name;this._touched[t]!==!0&&(this._touched={...this._touched,[t]:!0})}_onSaveToggle(e){this._local={...this._local,save_in_address_book:e.detail.checked},this._emit()}_emit(){this.dispatchEvent(new CustomEvent("address-change",{detail:this._local,bubbles:!0,composed:!0}))}}de=new WeakMap;ue=new WeakMap;he=new WeakMap;z([h({type:String})],V.prototype,"mode",2);z([h({type:Object})],V.prototype,"value",2);z([h({type:Boolean})],V.prototype,"showSaveInAddressBook",2);z([P()],V.prototype,"_local",1);z([P()],V.prototype,"_touched",1);z([P()],V.prototype,"_revealAll",1);customElements.get("address-form")||customElements.define("address-form",V);var Ni=Object.defineProperty,Mi=(i,e,t,r)=>{for(var s=void 0,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&Ni(e,t,s),s};function Li(i){const e=B(),t=e?.directoryData?.[i],r=t&&typeof t=="object"?t.name:null;if(typeof r=="string"&&r!=="")return r;try{const s=(e?.hyperion?.locale??"en").replace("_","-");return new Intl.DisplayNames([s],{type:"region"}).of(i)??i}catch{return i}}class Lt extends v{createRenderRoot(){return this}render(){const e=this.address,t=e.street.filter(s=>s.trim().length>0).join(", "),r=typeof e.region=="object"&&e.region?.region?e.region.region:"";return a`
            <div class="text-sm text-brand space-y-0.5">
                <p class="font-semibold">${gs(e)}</p>
                ${e.company?a`<p>${e.company}</p>`:null}
                <p>${t}</p>
                <p>
                    ${[e.city,r,e.postcode].filter(Boolean).join(", ")}
                </p>
                <p>${Li(e.country_id)}</p>
                ${e.telephone?a`<p>${e.telephone}</p>`:null}
            </div>
        `}}Mi([h({type:Object})],Lt.prototype,"address");customElements.get("address-card")||customElements.define("address-card",Lt);var Di=Object.defineProperty,Ui=Object.getOwnPropertyDescriptor,Dt=i=>{throw TypeError(i)},ze=(i,e,t,r)=>{for(var s=r>1?void 0:r?Ui(e,t):e,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=(r?o(e,t,s):o(s))||s);return r&&s&&Di(e,t,s),s},Ut=(i,e,t)=>e.has(i)||Dt("Cannot "+t),Vi=(i,e,t)=>(Ut(i,e,"read from private field"),t?t.call(i):e.get(i)),ji=(i,e,t)=>e.has(i)?Dt("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(i):e.set(i,t),Wi=(i,e,t,r)=>(Ut(i,e,"write to private field"),e.set(i,t),t),pe;const Gi={firstname:"Hyperion_Checkout::firstname_label",lastname:"Hyperion_Checkout::lastname_label",prefix:"Hyperion_Checkout::prefix_label",middlename:"Hyperion_Checkout::middlename_label",suffix:"Hyperion_Checkout::suffix_label",company:"Hyperion_Checkout::company_label",country_id:"Hyperion_Checkout::country_label",street:"Hyperion_Checkout::street_label_primary",postcode:"Hyperion_Checkout::postcode_label",city:"Hyperion_Checkout::city_label",region:"Hyperion_Checkout::region_label",telephone:"Hyperion_Checkout::telephone_label",fax:"Hyperion_Checkout::fax_label"};function O(i){return i!==null&&i.id!=null&&i.id!==""}class xe extends x(v){constructor(){super(...arguments),this.mode="shipping",ji(this,pe,!1),this._newAddressSeed=null,this._previous=null,this._openedAtConnect=!1,this._touched={},this._validationBaseline=0,this._orderValues=new Map,this._openNewForm=()=>{this._beginNewAddress(null)},this._closeNewForm=()=>{this._openedAtConnect=!1;const e=this._previous??this._firstUsable();this._showNewForm=!1,this._newAddressSeed=null,e!==null?this._selectSaved(e):this._clearSelection()}}get _showNewForm(){return Vi(this,pe)}set _showNewForm(e){Wi(this,pe,e)}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-host"),this._validationBaseline=G.get(),this._adoptInitialState()}_adoptInitialState(){if(p().savedAddresses.get().length===0)return;const r=this._currentAddress(),s=r!==null&&O(r)&&!Ce(r.country_id);if(r!==null&&!s){O(r)||(this._showNewForm=!0,this._openedAtConnect=!0);return}const n=this._firstUsable();if(n){this._selectSaved(n);return}r!==null&&this._clearSelection(),this._showNewForm=!0,this._openedAtConnect=!0}_firstUsable(){return p().savedAddresses.get().find(e=>Ce(e.country_id))??null}willUpdate(){this._openedAtConnect&&O(this._currentAddress())&&(this._showNewForm=!1,this._newAddressSeed=null,this._openedAtConnect=!1)}render(){const e=p(),t=e.savedAddresses.get(),r=this.mode==="shipping"?e.selectedShippingAddressId.get():e.selectedBillingAddressId.get();if(t.length===0)return a`
                <address-form
                    mode=${this.mode}
                    .showSaveInAddressBook=${!0}
                    .value=${this._seedForNewAddress()}
                    @address-change=${this._onNewAddressChange}
                ></address-form>
            `;const s=Ct(),n=ne.get(),o=this._currentAddress(),d=n!==null&&!this._showNewForm&&o!==null&&O(o)?n.render(this._orderFieldsHost(o)):u;return a`
            <div>
                <div class="hc-field-row hc-field-row-2"
                     role="radiogroup"
                     aria-label=${this.mode==="shipping"?l("Hyperion_Checkout::shipping_address_heading"):l("Hyperion_Checkout::billing_address_heading")}>
                    ${t.map(c=>Ce(c.country_id,s.directoryData)?this._renderCard(c,r,this._missingOfSaved(c,s)):this._renderUnavailableCard(c))}
                </div>
                ${d===u?u:a`<div class="mt-4" data-hyperion-address-order-fields>${d}</div>`}
                ${this._showNewForm?a`
                          <div class="mt-4 pt-4 border-t border-subtle">
                              <p class="text-sm font-medium text-brand mb-3">
                                  ${l("Hyperion_Checkout::add_new_address")}
                              </p>
                              <address-form
                                  mode=${this.mode}
                                  .showSaveInAddressBook=${!0}
                                  .value=${this._seedForNewAddress()}
                                  @address-change=${this._onNewAddressChange}
                              ></address-form>
                              <div class="mt-3">
                                  <hc-button variant="ghost"
                                             .label=${l("Hyperion_Checkout::cancel")}
                                             data-hyperion-address-cancel
                                             @click=${this._closeNewForm}></hc-button>
                              </div>
                          </div>
                      `:a`
                          <div class="mt-4">
                              <hc-button variant="secondary"
                                         .label=${l("Hyperion_Checkout::add_new_address")}
                                         data-hyperion-address-new
                                         @click=${this._openNewForm}></hc-button>
                          </div>
                      `}
            </div>
        `}_renderCard(e,t,r){const s=e.id??"",n=s===t&&!this._showNewForm;return a`
            <div class="flex flex-col" data-hyperion-address-card=${s}>
                <label class="flex flex-1 items-start gap-3 rounded-lg border p-3 cursor-pointer ${n?"border-accent bg-accent/5":"border-subtle bg-surface hover:border-accent"}">
                    <input
                        type="radio"
                        name="saved-${this.mode}-address"
                        class="mt-0.5 h-4 w-4 text-accent focus:ring-2 focus:ring-accent"
                        .checked=${n}
                        @change=${()=>this._selectSaved(e)}
                    />
                    <span class="flex-1">
                        <address-card .address=${e}></address-card>
                        ${r.length>0?a`<span class="mt-2 block text-sm text-error-strong" data-hyperion-address-incomplete>
                                  ${l("Hyperion_Checkout::address_incomplete_notice",{fields:this._fieldNames(r)})}
                              </span>`:u}
                    </span>
                </label>
                ${r.length>0&&!this._showNewForm?a`
                          <div class="mt-1">
                              <hc-button variant="ghost"
                                         .label=${l("Hyperion_Checkout::address_edit")}
                                         data-hyperion-address-edit
                                         @click=${()=>this._editSaved(e)}></hc-button>
                          </div>
                      `:u}
            </div>
        `}_renderUnavailableCard(e){const t=e.id??"",r=`hc-${this.mode}-address-${t}-unavailable`;return a`
            <div data-hyperion-address-card=${t} data-hyperion-address-unavailable>
                <label class="flex h-full items-start gap-3 rounded-lg border border-subtle bg-surface-raised p-3 cursor-default">
                    <input
                        type="radio"
                        name="saved-${this.mode}-address"
                        class="mt-0.5 h-4 w-4 text-accent"
                        .checked=${!1}
                        disabled
                        aria-describedby=${r}
                    />
                    <span class="flex-1">
                        <address-card .address=${e}></address-card>
                        <span id=${r} class="mt-2 block text-sm text-muted">
                            ${l(this.mode==="shipping"?"Hyperion_Checkout::address_country_not_shipped":"Hyperion_Checkout::address_country_not_billed")}
                        </span>
                    </span>
                </label>
            </div>
        `}_fieldNames(e){const t=ne.get();return e.map(r=>{const s=Gi[r];return s?l(s):t?.describe(r)?.label??r}).join(", ")}_missingOfSaved(e,t){const r=ne.get();return fs(e,t,this.mode).filter(s=>r?.describe(s)?.orderOnly!==!0)}_held(e){const t=this._currentAddress();if(t!==null&&O(t)&&String(t.id)===String(e.id))return t;const r=this._orderValues.get(String(e.id));return r===void 0?e:{...e,extension_attributes:{...e.extension_attributes??{},...r}}}_orderFieldsHost(e){const t=G.get()>this._validationBaseline,r=this;return{mode:this.mode,idPrefix:`hc-saved-${this.mode}`,orderOnly:!0,get address(){return r._currentAddress()??e},isTouched:s=>t||this._touched[s]===!0,touch:s=>{this._touched[s]!==!0&&(this._touched={...this._touched,[s]:!0})},change:s=>this._completeSaved(s)}}_completeSaved(e){if(!O(e))return;const t=p();this._orderValues.set(String(e.id),{...e.extension_attributes??{}}),this.mode==="shipping"?t.shippingAddress.set(e):t.billingAddress.set(e),this.dispatchEvent(new CustomEvent("address-change",{detail:e,bubbles:!0,composed:!0}))}_currentAddress(){const e=p();return this.mode==="shipping"?e.shippingAddress.get():e.billingAddress.get()}_seedForNewAddress(){if(this._newAddressSeed===null){const t=p().customer.get(),r=this._currentAddress();this._newAddressSeed=r!==null&&!O(r)?r:{country_id:E().defaultCountryId,street:[],city:"",firstname:t?.firstname??"",lastname:t?.lastname??"",telephone:r?.telephone??""}}return this._newAddressSeed}_beginNewAddress(e){this._openedAtConnect=!1;const t=this._currentAddress();this._previous=O(t)?t:this._previous,this._newAddressSeed=e,this._showNewForm=!0,this.mode==="shipping"&&p().estimateState.set("idle")}_editSaved(e){const t={...this._held(e)};delete t.id,delete t.customer_id,delete t.default_shipping,delete t.default_billing,delete t.inline,this._beginNewAddress(t)}_selectSaved(e){this._openedAtConnect=!1;const t=p(),r=this._currentAddress();r!==null&&O(r)&&r.extension_attributes!==void 0&&this._orderValues.set(String(r.id),{...r.extension_attributes});const s=this._held(e);this._showNewForm=!1,this._newAddressSeed=null,this._previous=null,this._touched={},this.mode==="shipping"?(t.selectedShippingAddressId.set(s.id??null),t.shippingAddress.set(s)):(t.selectedBillingAddressId.set(s.id??null),t.billingAddress.set(s)),this.dispatchEvent(new CustomEvent("saved-address-select",{detail:{address:s,mode:this.mode},bubbles:!0,composed:!0}))}_clearSelection(){const e=p();this.mode==="shipping"?(e.selectedShippingAddressId.set(null),e.shippingAddress.set(null)):(e.selectedBillingAddressId.set(null),e.billingAddress.set(null))}_onNewAddressChange(e){const t=p(),r={...e.detail};delete r.id,delete r.customer_id,this.mode==="shipping"?(t.selectedShippingAddressId.set(null),t.shippingAddress.set(r)):(t.selectedBillingAddressId.set(null),t.billingAddress.set(r))}}pe=new WeakMap;ze([h({type:String})],xe.prototype,"mode",2);ze([P()],xe.prototype,"_showNewForm",1);ze([P()],xe.prototype,"_touched",2);customElements.get("address-selector")||customElements.define("address-selector",xe);/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const _t=(i,e,t)=>{const r=new Map;for(let s=e;s<=t;s++)r.set(i[s],s);return r},be=je(class extends We{constructor(i){if(super(i),i.type!==At.CHILD)throw Error("repeat() can only be used in text expressions")}dt(i,e,t){let r;t===void 0?t=e:e!==void 0&&(r=e);const s=[],n=[];let o=0;for(const d of i)s[o]=r?r(d,o):o,n[o]=t(d,o),o++;return{values:n,keys:s}}render(i,e,t){return this.dt(i,e,t).values}update(i,[e,t,r]){const s=ti(i),{values:n,keys:o}=this.dt(e,t,r);if(!Array.isArray(s))return this.ut=o,n;const d=this.ut??=[],c=[];let _,g,b=0,f=s.length-1,y=0,m=n.length-1;for(;b<=f&&y<=m;)if(s[b]===null)b++;else if(s[f]===null)f--;else if(d[b]===o[y])c[y]=L(s[b],n[y]),b++,y++;else if(d[f]===o[m])c[m]=L(s[f],n[m]),f--,m--;else if(d[b]===o[m])c[m]=L(s[b],n[m]),Y(i,c[m+1],s[b]),b++,m--;else if(d[f]===o[y])c[y]=L(s[f],n[y]),Y(i,s[b],s[f]),f--,y++;else if(_===void 0&&(_=_t(o,y,m),g=_t(d,b,f)),_.has(d[b]))if(_.has(d[f])){const w=g.get(o[y]),S=w!==void 0?s[w]:null;if(S===null){const F=Y(i,s[b]);L(F,n[y]),c[y]=F}else c[y]=L(S,n[y]),Y(i,s[b],S),s[w]=null;y++}else Ae(s[f]),f--;else Ae(s[b]),b++;for(;y<=m;){const w=Y(i,c[m+1]);L(w,n[y]),c[y++]=w}for(;b<=f;){const w=s[b++];w!==null&&Ae(w)}return this.ut=o,Et(i,c),wt}});function I(i,e){const t=typeof i=="string"?Number(i):i;if(!Number.isFinite(t))return e.pattern.replace("%s","");const r=e.integerRequired?0:Math.max(0,e.requiredPrecision??e.precision??2),s=Math.abs(t).toFixed(r),[n,o=""]=s.split("."),d=e.groupLength>0?e.groupLength:3,c=(n??"0").split("").reverse(),_=[];for(let f=0;f<c.length;f+=d)_.push(c.slice(f,f+d).reverse().join(""));_.reverse();let g=_.join(e.groupSymbol);o.length>0&&(g=`${g}${e.decimalSymbol}${o}`);const b=e.pattern.replace("%s",g);return t<0?`-${b}`:b}var zi=Object.defineProperty,ke=(i,e,t,r)=>{for(var s=void 0,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&zi(e,t,s),s};function De(i){return i.available!==!1&&!!i.method_code}class Z extends v{constructor(){super(...arguments),this.selected=!1,this.disabled=!1,this.grouped=!1}createRenderRoot(){return this}render(){const e=this.method;if(!De(e))return this._renderError(e);const r=`hc-ship-${e.carrier_code}-${e.method_code}`,s=this.selected,n=s&&(E().hyperion?.shippingExtensions?.length??0)>0;return a`
            <label for=${r}
                   class="flex items-start justify-between gap-3 rounded-control border p-3 ${this.disabled?"cursor-default":"cursor-pointer"} ${s?"border-accent bg-accent/5":"border-subtle hover:border-accent bg-surface"}">
                <span class="flex min-w-0 items-start gap-3">
                    <input
                        id=${r}
                        type="radio"
                        name="shipping_method"
                        class="mt-0.5 h-4 w-4 shrink-0 text-accent focus:ring-2 focus:ring-accent"
                        .checked=${s}
                        ?disabled=${this.disabled}
                        @change=${this._onSelect}
                    />
                    <span class="block min-w-0 text-sm font-medium text-brand" data-shipping-method-title>
                        ${this.grouped?a`<span class="sr-only">${e.carrier_title}: </span>${e.method_title}`:a`${e.carrier_title}: ${e.method_title}`}
                    </span>
                </span>
                <span class="text-sm font-semibold text-brand text-right" data-shipping-method-price>
                    ${this._priceLabel(e)}
                </span>
            </label>
            ${n?a`<shipping-extension-host placement="below-method"
                                                data-shipping-method-extension
                                                .carrier=${e.carrier_code}
                                                .method=${e.method_code}></shipping-extension-host>`:u}
        `}_renderError(e){const t=`hc-ship-${e.carrier_code}-unavailable`,r=e.error_message;return a`
            <label for=${t}
                   class="flex items-start gap-3 rounded-control border border-subtle bg-surface p-3"
                   data-shipping-method-error>
                <input
                    id=${t}
                    type="radio"
                    name="shipping_method"
                    class="mt-0.5 h-4 w-4 shrink-0 text-accent"
                    .checked=${!1}
                    disabled
                    aria-describedby=${r?`${t}-message`:u}
                />
                <span class="block min-w-0">
                    <span class="block text-sm font-medium text-brand" data-shipping-method-title>${e.carrier_title}</span>
                    ${r?a`<span id="${t}-message" class="block text-xs text-danger mt-0.5">${r}</span>`:u}
                </span>
            </label>
        `}_priceLabel(e){const t=E(),r=j(),s=Number(e.price_incl_tax??e.amount??0),n=Number(e.price_excl_tax??e.amount??0);if(t.isDisplayShippingBothPrices&&s!==n)return l("Hyperion_Checkout::shipping_price_both",{excl:I(n,r),incl:I(s,r)});const o=t.isDisplayShippingPriceExclTax?n:s;return o===0?l("Hyperion_Checkout::shipping_free"):I(o,r)}_onSelect(){this.dispatchEvent(new CustomEvent("method-select",{detail:{carrier_code:this.method.carrier_code,method_code:this.method.method_code},bubbles:!0,composed:!0}))}}ke([h({type:Object})],Z.prototype,"method");ke([h({type:Boolean})],Z.prototype,"selected");ke([h({type:Boolean})],Z.prototype,"disabled");ke([h({type:Boolean})],Z.prototype,"grouped");customElements.get("shipping-method-row")||customElements.define("shipping-method-row",Z);function Yi(i){const e=new Map;for(const s of i)De(s)&&e.set(s.carrier_code,(e.get(s.carrier_code)??0)+1);const t=new Set,r=[];for(const s of i){const n=De(s)&&(e.get(s.carrier_code)??0)>1;n&&!t.has(s.carrier_code)&&(t.add(s.carrier_code),r.push({key:`carrier:${s.carrier_code}`,heading:s.carrier_title})),r.push({key:`rate:${s.carrier_code}:${s.method_code}`,method:s,grouped:n})}return r}class Ki extends x(v){createRenderRoot(){return this}render(){const e=p(),t=e.estimateState.get(),r=t==="idle"||t==="error"?[]:e.availableShippingMethods.get(),s=t==="loading",n=St(e);let o="";return s?o=l(r.length>0?"Hyperion_Checkout::shipping_updating":"Hyperion_Checkout::shipping_calculating"):n&&(o=l("Hyperion_Checkout::shipping_none_available")),a`
            <div class="min-h-[6.25rem] space-y-2" data-estimate-state=${t}>
                ${t==="idle"?a`<p class="text-sm text-muted" data-shipping-methods-idle>
                          ${l("Hyperion_Checkout::shipping_waiting_for_address")}
                      </p>`:u}
                ${s&&r.length===0?a`
                          <div class="space-y-2" aria-hidden="true" data-shipping-methods-loading>
                              <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse"></div>
                              <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse"></div>
                          </div>
                      `:u}
                ${n?a`<p class="text-sm text-danger" data-shipping-methods-none>
                          ${l("Hyperion_Checkout::shipping_none_available")}
                      </p>`:u}
                ${r.length>0?this._renderRows(r,s):u}
                <hc-section-status section="shipping-methods"></hc-section-status>
            </div>
            <p class="sr-only" role="status" data-shipping-methods-progress>${o}</p>
        `}_renderRows(e,t){const r=p().selectedShippingMethod.get();return a`
            <div role="radiogroup"
                 aria-label=${l("Hyperion_Checkout::shipping_method_aria")}
                 aria-busy=${t?"true":u}
                 class="space-y-2 ${t?"opacity-60":""}">
                ${be(Yi(e),s=>s.key,s=>"heading"in s?a`<p class="pt-1 text-xs font-semibold uppercase tracking-wider text-muted"
                              aria-hidden="true"
                              data-shipping-carrier>${s.heading}</p>`:a`
                          <shipping-method-row
                              class="block"
                              .method=${s.method}
                              .grouped=${s.grouped}
                              .disabled=${t}
                              .selected=${r?.carrier_code===s.method.carrier_code&&r.method_code===s.method.method_code}
                              @method-select=${this._onSelect}
                          ></shipping-method-row>
                      `)}
            </div>
        `}_onSelect(e){C().selectShippingMethod(e.detail)}}customElements.get("shipping-method-list")||customElements.define("shipping-method-list",Ki);function Xi(i){return a`<div class="rounded-control border border-subtle bg-surface p-3" data-shipping-address-replaced>
        <address-card .address=${i}></address-card>
    </div>`}function mt(){const i=p();return!i.isVirtual.get()&&($s()!==null||Ve(i))}class Ji extends x(v){constructor(){super(...arguments),this._modeControl=!1,this._openPolicy=()=>{const e=this.querySelector("dialog[data-hyperion-shipping-policy]");e&&(typeof e.showModal=="function"?e.showModal():e.setAttribute("open",""))},this._closePolicy=()=>{const e=this.querySelector("dialog[data-hyperion-shipping-policy]");e&&(typeof e.close=="function"?e.close():e.removeAttribute("open"))}}createRenderRoot(){return this}connectedCallback(){if(super.connectedCallback(),this.classList.add("hc-host"),(E().hyperion?.shippingExtensions?.length??0)>0&&!p().isVirtual.get()){const e=()=>A(()=>import("./shipping-extension-host-DwfBkAFY.js"),__vite__mapDeps([8,1,2,9,6,7,10]),import.meta.url);e().catch(()=>new Promise(t=>setTimeout(t,1e3)).then(e)).catch(t=>{console.error("[hyperion-checkout] the shipping extensions could not be loaded",t),bs(),this.requestUpdate()})}mt()?A(()=>import("./delivery-mode-DNAndpIl.js"),__vite__mapDeps([11,1,2]),import.meta.url).then(()=>this.querySelector("delivery-mode")?.updateComplete).catch(e=>{console.error("[hyperion-checkout] the delivery mode control could not be loaded",e)}).finally(()=>this._releaseControlPlaceholder()):et("delivery-mode")}disconnectedCallback(){super.disconnectedCallback(),q.subtle.untrack(()=>Be.get())?.disconnected?.()}_releaseControlPlaceholder(){Se("delivery-mode")!==null&&(et("delivery-mode"),this.requestUpdate())}render(){const e=p();if(e.isVirtual.get())return null;const t=Be.get(),r=Ve(e),s=mt()||this._modeControl;this._modeControl=s;let n;if(t!==null)n=t.address(r?u:this._renderEditor());else if(r){const o=ys();n=o===null?u:vs(o.id)??u}else e.shippingAddressOverride.get()!==null&&tt(e)!==null?n=Xi(tt(e)):n=this._renderEditor();return a`
            <div>
                ${s?a`${Se("delivery-mode")??u}<delivery-mode class="contents"></delivery-mode>`:u}
                ${r?u:a`<h3 class="mb-4 text-base font-semibold text-brand">
                          ${l("Hyperion_Checkout::shipping_address_heading")}
                      </h3>`}
                ${n}
                <hc-section-status section="shipping-address"></hc-section-status>
                <hc-slot-outlet name="after-shipping-address"></hc-slot-outlet>
                <div class=${r?"":"mt-4 pt-2 border-t border-subtle"}>
                    ${r?a`<hc-section-status section="shipping-methods"></hc-section-status>`:a`
                              <h3 class="text-base font-semibold text-brand mb-2">
                                  ${l("Hyperion_Checkout::shipping_method_heading")}
                              </h3>
                              <shipping-method-list></shipping-method-list>
                              ${t?.afterMethods()??Se("shipping-extensions")??u}
                          `}
                    <hc-slot-outlet name="after-shipping-methods"></hc-slot-outlet>
                    ${this._renderShippingPolicy()}
                </div>
            </div>
        `}_renderEditor(){const e=p();return e.customer.get()!==null?a`<address-selector mode="shipping"
                                      @saved-address-select=${this._onSavedPick}
                                      @address-change=${this._onAddressChange}
                                      @focusout=${this._onFormFocusOut}
                    ></address-selector>`:a`<address-form
                        mode="shipping"
                        .value=${e.shippingAddress.get()}
                        @address-change=${this._onAddressChange}
                        @focusout=${this._onFormFocusOut}
                    ></address-form>`}_renderShippingPolicy(){const e=E().shippingPolicy;if(!e||!e.isEnabled)return u;const t=Hi(e.shippingPolicyContent??"");return t.trim()===""?u:a`
            <div class="pt-3">
                <button type="button"
                        class="flex min-h-6 items-center text-sm font-medium text-accent hover:underline"
                        data-hyperion-shipping-policy-open
                        @click=${this._openPolicy}>
                    ${l("Hyperion_Checkout::shipping_policy_open")}
                </button>
                <dialog class="w-full max-w-lg rounded-md border border-subtle bg-surface p-0 text-brand shadow-lg backdrop:bg-black/40"
                        aria-labelledby="hc-shipping-policy-heading"
                        data-hyperion-shipping-policy>
                    <div class="p-4 space-y-3">
                        <h3 id="hc-shipping-policy-heading" class="text-base font-semibold text-brand">
                            ${l("Hyperion_Checkout::shipping_policy_heading")}
                        </h3>
                        <div class="text-sm text-brand space-y-2 max-h-[60vh] overflow-y-auto">${xi(t)}</div>
                        <div class="flex justify-end">
                            <hc-button variant="secondary"
                                       .label=${l("Hyperion_Checkout::shipping_policy_close")}
                                       @click=${this._closePolicy}></hc-button>
                        </div>
                    </div>
                </dialog>
            </div>
        `}_onAddressChange(e){const t=p(),r=t.shippingAddress.get()?.country_id??"";t.shippingAddress.set(e.detail),r!==""&&e.detail.country_id!==r?C().estimateShippingNow():C().scheduleShippingEstimate()}_onFormFocusOut(e){const t=e.currentTarget,r=e.relatedTarget;t!==null&&r instanceof Node&&t.contains(r)||C().flushShippingForm()}_onSavedPick(){C().estimateShippingNow()}}customElements.get("checkout-shipping")||customElements.define("checkout-shipping",Ji);xs(()=>A(()=>import("./payment-host-VzxOMkNA.js").then(i=>i.m),__vite__mapDeps([12,1,2,9,6,7,5]),import.meta.url));var Qi=Object.defineProperty,Ye=(i,e,t,r)=>{for(var s=void 0,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&Qi(e,t,s),s};class we extends x(v){constructor(){super(...arguments),this.row=null,this.unsupported=null,this.selected=!1,this._onRetryRow=()=>{const e=this.row;e!==null&&(D()?.retryRow(st(e.method.code,e.token)),this.requestUpdate())},this._onRetryEntry=()=>{const e=this.unsupported?.entry;e&&it().then(t=>t.retryEntry(e))}}createRenderRoot(){return this}render(){const e=D();if(this.unsupported!==null)return e===null?u:e.renderUnsupportedRow(this.unsupported,this._onRetryEntry);const t=this.row;if(t===null)return u;const r=t.method,s=t.token?`hc-pay-${t.token.key}`:`hc-pay-${r.code}`,n=t.token&&e!==null?e.tokenTitle(t):r.title;return a`
            <div class="rounded-md border ${this.selected?"border-accent bg-accent/5":"border-subtle bg-surface"}">
                <label for=${s}
                       class="flex items-start gap-3 p-3 cursor-pointer ${t.pending?"cursor-not-allowed":""}">
                    <input
                        id=${s}
                        type="radio"
                        name="payment_method"
                        class="mt-0.5 h-4 w-4 text-accent focus:ring-2 focus:ring-accent"
                        .checked=${this.selected}
                        ?disabled=${t.pending}
                        @change=${this._onSelect}
                    />
                    <span class="text-sm">
                        <span class="font-medium text-brand">${n}</span>
                    </span>
                </label>
                ${this.selected&&e!==null?e.renderRowBody(t,this._onRetryRow):u}
            </div>
        `}updated(){if(!this.isConnected)return;const e=this.row;if(!this.selected||e===null||this.unsupported!==null)return;const t=D();if(t===null){it().then(()=>this.requestUpdate(),o=>{console.error("[hyperion-checkout] the payment host could not be loaded",o)});return}const r=this.querySelector("[data-payment-body]");if(r===null)return;const s=st(e.method.code,e.token),n=t.elementFor({rowKey:s,entry:e.entry,method:{code:e.method.code,title:e.method.title},token:e.token});if(n===null){ks(e.entry);return}t.attach(r,s,n)}_onSelect(){const e=this.row;e!==null&&this.dispatchEvent(new CustomEvent("payment-select",{detail:{code:e.method.code,...e.token?{publicHash:e.token.publicHash}:{}},bubbles:!0,composed:!0}))}}Ye([h({attribute:!1})],we.prototype,"row");Ye([h({attribute:!1})],we.prototype,"unsupported");Ye([h({type:Boolean})],we.prototype,"selected");customElements.get("payment-method-row")||customElements.define("payment-method-row",we);class Zi extends x(v){constructor(){super(...arguments),this._last=null,this._announcement=""}createRenderRoot(){return this}render(){const e=p(),t=ws(e.availablePaymentMethods.get(),e.totals.get()),r=e.selectedPaymentMethod.get(),s=t.map(n=>n.code).join(",");return this._last!==null&&this._last.codes!==s&&this._last.selected!==null&&r===null?this._announcement=l("Hyperion_Checkout::payment_methods_updated"):this._last!==null&&this._last.codes!==s&&(this._announcement=""),this._last={codes:s,selected:r},a`
            <p class="sr-only" role="status" aria-live="polite" data-payment-methods-status>${this._announcement}</p>
            ${this._renderList(t)}
        `}_renderList(e){const t=p();Cs(e);const r=Ss(e),s=D();if(s!==null)for(const d of r)s.checkUsable(d.entry,d.method.code);const n=t.selectedPaymentMethod.get(),o=s!==null&&s.showsUnsupportedPayments()?s.unsupportedRows(t.availablePaymentMethods.get()):[];if(r.length===0&&o.length===0){if(t.quoteWritesPending.get()>0||t.isSettlingTotals.get()||t.isLoadingShippingMethods.get()||t.estimateState.get()==="loading")return a`
                    <div class="space-y-2"
                         aria-busy="true"
                         aria-label=${l("Hyperion_Checkout::payment_method_aria")}
                         data-payment-methods-loading>
                        <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse" aria-hidden="true"></div>
                        <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse" aria-hidden="true"></div>
                    </div>
                `;if(e.length===0&&!t.isVirtual.get()&&t.appliedShippingMethod.get()===null){const c=St(t);return a`<p class="text-sm text-muted" data-payment-methods-waiting>
                    ${c?l("Hyperion_Checkout::shipping_none_available"):l("Hyperion_Checkout::payment_waiting_for_shipping")}
                </p>`}return s?.reportHidden(e.filter(c=>As(c.code)!==null).map(c=>c.code)),a`<p class="text-sm text-danger" role="alert" data-payment-methods-none>
                ${l("Hyperion_Checkout::payment_none_available")}
            </p>`}return a`
            <div role="radiogroup"
                 aria-label=${l("Hyperion_Checkout::payment_method_aria")}
                 class="space-y-2">
                ${be(r,d=>d.token?.publicHash??d.method.code,d=>a`
                    <payment-method-row
                        class="block"
                        .row=${d}
                        .selected=${n===d.method.code&&(d.token===null||Es(d.method.code)?.publicHash===d.token.publicHash)}
                        @payment-select=${this._onSelect}
                    ></payment-method-row>
                `)}
                ${o.length>0?be(o,d=>`unsupported:${d.method.code}`,d=>a`
                        <payment-method-row class="block" .unsupported=${d}></payment-method-row>
                    `):u}
            </div>
        `}_onSelect(e){const t=p();if(Ps(e.detail.code),e.detail.publicHash){Hs(e.detail.code,e.detail.publicHash),t.selectedPaymentMethod.set(e.detail.code);return}t.selectedPaymentMethod.set(e.detail.code),C().savePaymentMethod()}}customElements.get("payment-method-list")||customElements.define("payment-method-list",Zi);class er extends x(v){createRenderRoot(){return this}render(){const e=p(),t=e.isVirtual.get(),r=Fs(e),s=Ve(e),n=s||e.shippingAddressOverride.get()?.separateBilling===!0,o=e.billingAddress.get(),c=e.customer.get()!==null?a`<address-selector mode="billing"
                                      @address-change=${this._onBillingChange}
                                      @saved-address-select=${this._onSavedBillingPick}
                    ></address-selector>`:a`<address-form
                        mode="billing"
                        .value=${o}
                        .showSaveInAddressBook=${e.customer.get()!==null}
                        @address-change=${this._onBillingChange}
                    ></address-form>`;return a`
            <section class="space-y-4">
                ${t?a`
                          <div class="space-y-3">
                              <h3 class="text-base font-semibold text-heading">
                                  ${l("Hyperion_Checkout::billing_address_heading")}
                              </h3>
                              ${c}
                              <hc-section-status section="billing"></hc-section-status>
                          </div>
                      `:a`
                          ${n?u:a`<hc-checkbox
                                    name="billing_same_as_shipping"
                                    label=${l("Hyperion_Checkout::billing_same_as_shipping")}
                                    .checked=${r}
                                    @value-change=${this._onToggle}
                                ></hc-checkbox>`}
                          ${r?u:a`
                                    <div class="space-y-3 pt-2 border-t border-subtle">
                                        <h3 class="text-base font-semibold text-heading">
                                            ${l("Hyperion_Checkout::billing_address_heading")}
                                        </h3>
                                        ${s?a`<p class="text-sm text-muted" data-billing-pickup-hint>
                                                  ${l("Hyperion_Checkout::billing_required_for_pickup")}
                                              </p>`:u}
                                        ${c}
                                        <hc-section-status section="billing"></hc-section-status>
                                    </div>
                                `}
                      `}
                <div class="pt-2 border-t border-subtle">
                    <h3 class="text-base font-semibold text-heading mb-2">
                        ${l("Hyperion_Checkout::payment_method_heading")}
                    </h3>
                    <hc-slot-outlet name="before-payment-methods"></hc-slot-outlet>
                    <payment-method-list></payment-method-list>
                    <hc-section-status section="payment"></hc-section-status>
                </div>
            </section>
        `}_onToggle(e){p().billingSameAsShipping.set(e.detail.checked),C().invalidateBillingSync(),C().syncBillingAddress()}_onBillingChange(e){p().billingAddress.set(e.detail),C().invalidateBillingSync(),C().scheduleBillingSync()}_onSavedBillingPick(){C().invalidateBillingSync(),C().syncBillingAddress()}}customElements.get("checkout-payment")||customElements.define("checkout-payment",er);function gt(i,e,t,r,s){return e==="both"?[{code:`${i.code}_excl`,label:s.exclTax(i.title),value:t,kind:"regular"},{code:`${i.code}_incl`,label:s.inclTax(i.title),value:r,kind:"regular"}]:[{code:i.code,label:i.title,value:e==="including"?r:t,kind:"regular"}]}function ft(i,e){const t={code:"shipping",label:i,value:0,kind:"regular"};return e.shippingNotCalculated!==void 0&&(t.text=e.shippingNotCalculated),t}function tr(i,e){const t=i.title??"";if(i.percent==null||!Number.isFinite(Number(i.percent)))return t;const r=e.percent?e.percent(Number(i.percent)):`${Number(i.percent)}%`;return t===""?r:`${t} (${r})`}function sr(i,e,t){const r=Number(i.value);if(r===0&&!e.isZeroTaxDisplayed)return[];const s=[];if(e.isFullTaxSummaryDisplayed){const o=i.extension_attributes?.tax_grandtotal_details??[];for(const d of o)s.push({code:"tax_rate",label:(d.rates??[]).map(c=>tr(c,t)).filter(c=>c!=="").join(", "),value:Number(d.amount??0),kind:"detail"})}return s.push({code:i.code,label:i.title,value:r,kind:"regular"}),s}const bt="grand_total",ir=["tax_subtotal","tax_shipping","weee","msrp"];function yt(i,e){if(i==null||Array.isArray(i)||!Object.hasOwn(i,e))return;const t=i[e];if(typeof t!="number"&&(typeof t!="string"||t.trim()===""))return;const r=Number(t);return Number.isFinite(r)?r:void 0}function rr(i,e){const t=yt(e,bt),r=t===void 0?Number.MAX_VALUE:t-.5;let s=-Number.MAX_VALUE;const n=i.map((o,d)=>{const c=yt(e,o.code);let _;return c!==void 0?(_=c,ir.includes(o.code)||(s=c)):_=o.code===bt?1/0:Math.min(s,r),{segment:o,position:_,index:d}});return n.sort((o,d)=>o.position===d.position?o.index-d.index:o.position<d.position?-1:1),n.map(o=>o.segment)}function vt(i,e,t,r={}){const s=[],n=r.shippingPending===!0,o=rr(i.total_segments,r.totalsSort),d=o.some(c=>c.code==="shipping");for(const c of o)switch(c.code){case"subtotal":s.push(...gt(c,e.reviewTotalsDisplayMode,Number(i.subtotal),Number(i.subtotal_incl_tax),t)),n&&!d&&s.push(ft(t.shippingTitle??"",t));break;case"shipping":n?s.push(ft(c.title||(t.shippingTitle??""),t)):c.value!==null&&c.value!==void 0&&s.push(...gt(c,e.reviewShippingDisplayMode,Number(i.shipping_amount),Number(i.shipping_incl_tax),t));break;case"tax":s.push(...sr(c,e,t));break;case"grand_total":{const _=Number(c.value),g={code:c.code,label:c.title,value:_,kind:"grand"};n&&(g.provisional=!0),e.includeTaxInGrandTotal&&(s.push({code:"grand_total_excl",label:t.exclTax(c.title),value:_-Number(i.tax_amount),kind:"regular"}),g.label=t.inclTax(c.title)),s.push(g);break}default:{if(c.value===null||c.value===void 0)break;const _=Number(c.value);if(!Number.isFinite(_)||_===0)break;const g={code:c.code,label:c.title,value:_,kind:"regular"};_<0&&(g.tone="discount"),s.push(g)}}return s}function nr(i,e,t){return i==="excluding"?e:t}function Vt(i){return!i.isVirtual.get()&&i.appliedShippingMethod.get()===null&&i.optimisticTotals.get()===null}function Ke(i=p()){const e=i.totals.get(),t=i.optimisticTotals.get(),r=t??e;if(!r)return null;const s=r.total_segments.find(o=>o.code==="grand_total"),n=s?.value??r.grand_total;return{label:s?.title??"",text:I(n,j()),settled:t===null&&!i.isSettlingTotals.get()&&!Vt(i)}}function or(i){try{return new Intl.NumberFormat(Ts(),{style:"percent",maximumFractionDigits:4}).format(i/100)}catch{return`${i}%`}}function ar(){return{exclTax:i=>l("Hyperion_Checkout::total_excl_tax",{title:i}),inclTax:i=>l("Hyperion_Checkout::total_incl_tax",{title:i}),shippingNotCalculated:l("Hyperion_Checkout::shipping_not_calculated"),shippingTitle:l("Hyperion_Checkout::shipping_heading"),percent:or}}const lr={grand:"mt-auto flex items-center justify-between gap-3 pt-2 border-t border-subtle text-base font-bold text-heading",detail:"flex items-center justify-between gap-3 text-xs text-muted",regular:"flex items-center justify-between gap-3 text-sm text-brand"};function cr(i){const e=new Map;return i.map(t=>{const r=e.get(t.code)??0;e.set(t.code,r+1);const s=t.text===void 0?t.code:`${t.code}:text`;return{key:r===0?s:`${s}:${r}`,row:t}})}class dr extends x(v){constructor(){super(...arguments),this._seenGrand=null,this._announcement=""}createRenderRoot(){return this}render(){const e=p(),t=e.totals.get(),r=e.optimisticTotals.get()??t;if(!r)return null;const s=e.isSettlingTotals.get(),n=e.isVirtual.get(),o=E(),d=j(),c=ar(),_={shippingPending:Vt(e),totalsSort:o.hyperion?.totalsSort},g=vt(r,o,c,_),b=t===null||t===r?g:vt(t,o,c,_),f=t===null?void 0:b.find(m=>m.kind==="grand");this._trackAnnouncement(f?`${f.label} ${I(f.value,d)}`:null,e.optimisticTotals.get()===null&&!s);const y=this._baseChargeNotice(r.base_currency_code,r.quote_currency_code,r.base_grand_total);return a`
            <dl class="flex flex-col gap-1.5 ${n?"min-h-[5.3125rem]":"min-h-[6.9375rem]"}"
                data-hyperion-totals>
                ${be(cr(g),m=>m.key,({row:m})=>{const w=m.kind==="grand"&&(s||m.provisional===!0);return a`
                        <div class="${lr[m.kind]} ${m.tone==="discount"?"text-success":""}"
                             data-total=${m.code}
                             ?data-provisional=${w}
                             aria-busy=${m.kind==="grand"&&s?"true":u}>
                            <dt class="min-w-0 flex-1 truncate" title=${m.label}>${m.label}</dt>
                            <dd class="shrink-0 whitespace-nowrap text-right ${m.text!==void 0?"text-muted":""}">
                                ${m.text??I(m.value,d)}
                            </dd>
                        </div>
                        ${m.code==="shipping"?this._shippingSummaries(e):u}
                    `})}
            </dl>
            ${y!==null?a`<p class="mt-1 text-xs text-muted text-right" data-base-charge-notice>${y}</p>`:u}
            <div role="status"
                 aria-live="polite"
                 class="sr-only"
                 data-hyperion-grand-total-live>${this._announcement}</div>
        `}_shippingSummaries(e){const t=Be.get();return t!==null?t.summary():e.isVirtual.get()?u:Rs(e.selectedShippingMethod.get())}_trackAnnouncement(e,t){if(!(e===null||e===this._seenGrand)){if(this._seenGrand===null){this._seenGrand=e;return}t&&(this._announcement=l("Hyperion_Checkout::summary_updated",{total:e}),this._seenGrand=e)}}_baseChargeNotice(e,t,r){if(typeof e!="string"||typeof t!="string"||e===""||t===""||e===t)return null;const s=E().basePriceFormat??j();return l("Hyperion_Checkout::base_charge_notice",{amount:I(r,s)})}}customElements.get("summary-totals")||customElements.define("summary-totals",dr);function ur(i,e=!1){const t=i.weee_tax_applied;if(t==null||t==="")return[];let r;try{r=typeof t=="string"?JSON.parse(t):t}catch{return[]}if(!Array.isArray(r))return[];const s=[];for(const n of r){if(!n||typeof n!="object")continue;const o=n,d=Number(e?o.amount_incl_tax??o.amount:o.amount),c=Number(e?o.row_amount_incl_tax??o.row_amount:o.row_amount);!Number.isFinite(c)||c<=0||s.push({title:typeof o.title=="string"&&o.title!==""?o.title:l("Hyperion_Checkout::fpt_fallback_title"),amount:Number.isFinite(d)?d:0,rowAmount:c})}return s}var hr=Object.defineProperty,jt=(i,e,t,r)=>{for(var s=void 0,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&hr(e,t,s),s};class Xe extends v{constructor(){super(...arguments),this.eager=!1}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.hasAttribute("role")||this.setAttribute("role","listitem")}render(){const e=this.item,t=E(),r=this._imageFromConfig(t,String(e.item_id))??e.thumbnail??"",s=this._parseOptions(e.options),n=t.isWeeeEnabled?ur(e,t.reviewItemPriceDisplayMode==="including"):[],o=t.hyperion.itemMessages?.[String(e.item_id)],d=Array.isArray(o)?o.filter(c=>typeof c=="string"&&c!==""):[];return a`
            <div class="flex gap-3 py-2">
                ${r?a`<img src=${r}
                                alt=""
                                width="64"
                                height="64"
                                class="h-16 w-16 shrink-0 rounded-control border border-subtle object-cover bg-surface-raised"
                                loading=${this.eager?"eager":"lazy"}>`:a`<div class="h-16 w-16 shrink-0 rounded-control border border-subtle bg-surface-raised"></div>`}
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-medium text-brand line-clamp-2" title=${e.name}>${e.name}</p>
                    ${s.length>0?a`<ul class="text-xs text-muted space-y-0.5 mt-0.5">
                                ${s.map(c=>a`
                                    <li><span>${c.label}:</span> <span>${c.value}</span></li>
                                `)}
                            </ul>`:null}
                    ${n.length>0?a`<ul class="text-xs text-muted mt-0.5" data-hyperion-fpt>
                                ${n.map(c=>a`
                                    <li>${c.title}: ${I(c.rowAmount,j())}</li>
                                `)}
                            </ul>`:null}
                    <p class="text-xs text-muted mt-1">${l("Hyperion_Checkout::qty_label")} ${String(e.qty)}</p>
                    ${d.map(c=>a`
                        <p class="mt-1 text-xs font-medium text-muted" data-hyperion-item-message>${c}</p>
                    `)}
                </div>
                <div class="text-sm font-semibold text-brand whitespace-nowrap">
                    ${I(this._rowTotal(e,t),j())}
                </div>
            </div>
        `}_rowTotal(e,t){const r=Number(e.row_total),s=Number(e.row_total_incl_tax??e.row_total);return nr(t.reviewItemPriceDisplayMode,r,s)}_parseOptions(e){if(!e)return[];let t;if(typeof e=="string")try{const r=JSON.parse(e);t=Array.isArray(r)?r:[]}catch{return[]}else t=e;return t.map(r=>({label:String(r.label??""),value:Pi(String(r.value??""))}))}_imageFromConfig(e,t){const s=e.imageData;if(!s||typeof s!="object")return null;const n=s[t];if(!n||typeof n!="object")return null;const o=n.src;return typeof o=="string"?o:null}}jt([h({type:Object})],Xe.prototype,"item");jt([h({type:Boolean})],Xe.prototype,"eager");customElements.get("summary-item")||customElements.define("summary-item",Xe);var pr=Object.defineProperty,_r=Object.getOwnPropertyDescriptor,Wt=i=>{throw TypeError(i)},Gt=(i,e,t,r)=>{for(var s=_r(e,t),n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&pr(e,t,s),s},zt=(i,e,t)=>e.has(i)||Wt("Cannot "+t),$t=(i,e,t)=>(zt(i,e,"read from private field"),t?t.call(i):e.get(i)),xt=(i,e,t)=>e.has(i)?Wt("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(i):e.set(i,t),kt=(i,e,t,r)=>(zt(i,e,"write to private field"),e.set(i,t),t),_e,me;const X="sales_rule_coupon_request";class Je extends x(v){constructor(){super(...arguments),xt(this,_e,!1),xt(this,me,!1),this._appliedId=`${ye()}-coupon-applied`,this._onCodeInput=e=>{M.set(e.detail.value);const t=p();t.couponError.get()!==null&&t.couponError.set(null)},this._cancel=()=>{this._open=!1,M.set(""),p().couponError.set(null)},this._onSubmit=e=>{e.preventDefault(),M.get().trim()!==""&&this._apply()},this._apply=async()=>{if(this._busy)return;const e=p();if(Os(e,X)&&Is(e,X)===""){Ue(X,l("Hyperion_Checkout::validation_required")),qs(X);return}this._busy=!0;let t;try{t=await C().applyCoupon(M.get().trim()),t&&(M.set(""),this._open=!1)}finally{this._busy=!1}t&&await this._keepFocus("[data-coupon-remove] button")},this._remove=async()=>{this._busy=!0;try{await C().removeCoupon()}finally{this._busy=!1}await this._keepFocus('input[name="coupon_code"], [data-coupon-toggle]')}}get _open(){return $t(this,_e)}set _open(e){kt(this,_e,e)}get _busy(){return $t(this,me)}set _busy(e){kt(this,me,e)}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),M.get().trim()!==""&&(this._open=!0)}render(){const e=p(),t=M.get(),r=e.appliedCoupon.get(),s=ge(X)===null?e.couponError.get():null;return r?a`
                <div class="rounded-md border border-accent/30 bg-accent/5 p-3">
                    <div class="flex items-center justify-between gap-3">
                        <div id=${this._appliedId}>
                            <p class="text-sm font-medium text-brand">
                                ${l("Hyperion_Checkout::coupon_applied")}
                            </p>
                            <p class="text-xs text-brand">
                                <code>${r}</code>
                            </p>
                        </div>
                        <hc-button variant="ghost"
                                   data-coupon-remove
                                   described-by=${this._appliedId}
                                   .label=${l("Hyperion_Checkout::coupon_remove")}
                                   .loading=${this._busy}
                                   @click=${this._remove}></hc-button>
                    </div>
                </div>
            `:this._open?a`
            <form class="space-y-2" novalidate @submit=${this._onSubmit}>
                <hc-text-input
                    label=${l("Hyperion_Checkout::coupon_code_label")}
                    name="coupon_code"
                    enter-hint="go"
                    .announce=${!0}
                    .value=${t}
                    .error=${s??""}
                    @value-change=${this._onCodeInput}
                ></hc-text-input>
                <hc-coupon-captcha></hc-coupon-captcha>
                <div class="flex gap-2">
                    <hc-button variant="primary"
                               type="submit"
                               .label=${l("Hyperion_Checkout::coupon_apply")}
                               .disabled=${t.trim().length===0}
                               .loading=${this._busy}></hc-button>
                    <hc-button variant="ghost"
                               .label=${l("Hyperion_Checkout::cancel")}
                               @click=${this._cancel}></hc-button>
                </div>
            </form>
        `:a`
                <button type="button"
                        class="text-sm font-medium text-accent hover:underline"
                        data-coupon-toggle
                        @click=${()=>{this._open=!0}}>
                    ${l("Hyperion_Checkout::coupon_have_code")}
                </button>
            `}async _keepFocus(e){await this.updateComplete;const t=document.activeElement;if(t!==null&&t!==document.body&&t.isConnected)return;this.querySelector(e)===null&&await Promise.all(Array.from(this.querySelectorAll("hc-button, hc-text-input")).map(s=>s.updateComplete)),this.querySelector(e)?.focus({preventScroll:!0})}}_e=new WeakMap;me=new WeakMap;Gt([P()],Je.prototype,"_open");Gt([P()],Je.prototype,"_busy");customElements.get("coupon-form")||customElements.define("coupon-form",Je);var mr=Object.defineProperty,gr=(i,e,t,r)=>{for(var s=void 0,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&mr(e,t,s),s};const fr=3;class Yt extends x(v){constructor(){super(...arguments),this.collapsible=!1}createRenderRoot(){return this}render(){return this.collapsible?this._renderCollapsible():a`
            <div class="rounded-card border border-subtle bg-surface-raised">
                ${this._renderContent()}
            </div>
        `}_renderCollapsible(){const e=p(),t=e.items.get().reduce((s,n)=>s+(Number(n.qty)||0),0),r=Ke(e);return a`
            <details class="group rounded-card border border-subtle bg-surface-raised">
                <summary class="flex h-[3.375rem] cursor-pointer list-none items-center justify-between gap-3 rounded-card px-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden"
                         data-hyperion-summary-bar>
                    <span class="flex min-w-0 items-center gap-2 text-sm font-medium text-brand">
                        <svg class="h-4 w-4 shrink-0 group-open:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                        </svg>
                        <span class="truncate">${Bs("Hyperion_Checkout::summary_items",t)}</span>
                    </span>
                    <span class="shrink-0 text-base font-bold text-heading" data-hyperion-summary-bar-total>
                        ${r?.text??u}
                    </span>
                </summary>
                <div class="border-t border-subtle">
                    ${this._renderContent()}
                </div>
            </details>
        `}_renderContent(){const e=p().items.get(),t=E(),r=t.hyperion?.cartUrl||t.cartUrl;return a`
            <section aria-labelledby="hc-summary-heading" class="p-4 space-y-3">
                <div class="flex items-baseline justify-between gap-3">
                    <h2 id="hc-summary-heading" class="text-lg font-bold text-heading tracking-tight">
                        ${l("Hyperion_Checkout::summary_heading")}
                    </h2>
                    ${r?a`<a href=${r}
                                  class="shrink-0 text-sm font-medium text-accent hover:underline"
                                  data-hyperion-edit-cart>${l("Hyperion_Checkout::summary_edit_cart")}</a>`:u}
                </div>
                <div role="list" class="divide-y divide-subtle">
                    ${e.map((s,n)=>a`
                        <summary-item class="block" .item=${s} .eager=${n<fr}></summary-item>
                    `)}
                </div>
                <div class="border-t border-subtle pt-3">
                    <summary-totals></summary-totals>
                    <hc-slot-outlet name="summary-after-totals"></hc-slot-outlet>
                </div>
                <coupon-form class="block"></coupon-form>
                <hc-section-status section="coupon"></hc-section-status>
            </section>
        `}}gr([h({type:Boolean,reflect:!0})],Yt.prototype,"collapsible");customElements.get("order-summary")||customElements.define("order-summary",Yt);var br=Object.defineProperty,Kt=(i,e,t,r)=>{for(var s=void 0,n=i.length-1,o;n>=0;n--)(o=i[n])&&(s=o(e,t,s)||s);return s&&br(e,t,s),s};function yr(i){if(i===null)return!1;const e=js(i);return(e===null?null:Ws(e).ownsPlaceOrder)??Gs(i)?.ownsPlaceOrder===!0}class Qe extends x(v){constructor(){super(...arguments),this._selectors=Ns(),this._hint=null,this._invalid=[],this._onClick=async()=>{if(p().orderOutcome.get()!=="none")return;const e=await Ms();e.status==="blocked"&&await this._revealMissing(e.reason),await this._takeLostFocus()}}createRenderRoot(){return this}willUpdate(){if(this._hint===null)return;const e=p();e.orderOutcome.get()!=="none"||e.sessionExpired.get()||e.quoteGone.get()||this._selectors.canPlaceOrder.get()?(this._hint=null,this._invalid=[]):this._hint===Ls()&&(this._hint=Ds(e,this._selectors))}render(){const e=p(),t=D(),r=e.orderOutcome.get()==="placed"&&t!==null,s=t?.renderOrderPlaced(Us(E().defaultSuccessPageUrl??""),r)??u;return a`${r?u:this._renderButton()}${s}`}_renderButton(){const e=p(),t=D();if(yr(e.selectedPaymentMethod.get()))return u;const r=this._selectors.canPlaceOrder.get(),s=e.isPlacingOrder.get()||e.orderOutcome.get()==="placing",n=Ke(e);let o=l("Hyperion_Checkout::place_order");return s?o=l("Hyperion_Checkout::placing_order"):n!==null&&n.settled&&(o=l("Hyperion_Checkout::place_order_amount",{total:n.text})),a`
            <hc-button variant="primary"
                       class="block"
                       data-hyperion-place-order
                       .label=${o}
                       .softDisabled=${!r}
                       .loading=${s}
                       @click=${this._onClick}></hc-button>
            ${this._hint!==null?a`<p class="mt-2 text-sm text-danger"
                          role="status"
                          tabindex="-1"
                          data-place-order-hint>${this._hint}</p>`:u}
            ${this._hint!==null&&t!==null?t.renderErrorSummary(this._invalid):u}
        `}async _takeLostFocus(){await this.updateComplete,!(document.activeElement!==null&&document.activeElement!==document.body)&&this.querySelector("[data-hyperion-place-order] button")?.focus({preventScroll:!0})}async _revealMissing(e){if(e==="busy"||e==="write-failed"||e==="outcome-unknown")return;const t=p();if(!this._selectors.emailValid.get()){const _=re(t.email.get());_&&t.fieldErrors.set({...t.fieldErrors.get(),email:l(_)})}const r=document.activeElement;if(Ri(),this._hint=Vs(t,e),e==="updating")return;await this.updateComplete,await new Promise(_=>setTimeout(_,0));const s=this.closest("checkout-app")??document,n=Array.from(s.querySelectorAll('[aria-invalid="true"]'));this._invalid=D()?.invalidFieldsOf(n)??[];const o=document.activeElement,d=o!==null&&o!==r&&o!==document.body;(s.querySelector(d?'[aria-invalid="true"],:focus':'[aria-invalid="true"]')??this.querySelector("[data-place-order-hint]"))?.focus()}}Kt([P()],Qe.prototype,"_hint");Kt([P()],Qe.prototype,"_invalid");customElements.get("place-order-button")||customElements.define("place-order-button",Qe);class vr extends x(v){createRenderRoot(){return this}render(){const e=p(),t=e.globalError.get(),r=e.minimumOrderError.get();return!t&&!r?u:a`
            <div role="alert"
                 data-error-banner
                 class="rounded-md border border-danger/40 bg-danger/5 p-3 flex items-start gap-3">
                <p class="flex-1 text-sm text-error-strong">${t??r??""}</p>
                ${t?a`<button type="button"
                                   class="text-xs text-error-strong hover:underline"
                                   @click=${()=>e.globalError.set(null)}>
                              ${l("Hyperion_Checkout::dismiss")}
                          </button>`:u}
            </div>
        `}}customElements.get("error-banner")||customElements.define("error-banner",vr);function $r(){const i=B()?.hyperion;if(i?.loginUrl)return i.loginUrl;const e=i?.baseUrl??"/";return`${e.endsWith("/")?e:`${e}/`}customer/account/login/`}let xr=()=>A(()=>import("./loading-overlay-CR7VzcDS.js"),__vite__mapDeps([13,1,2]),import.meta.url),Te=null;function Oe(){return Te??=xr().catch(i=>{throw Te=null,console.error("[hyperion-checkout] the order overlay could not be loaded",i),i}),Te}function kr(){Oe().catch(Oe).catch(()=>{});let i;try{i=p()}catch{return}zs(()=>i.sessionExpired.get()||i.isPlacingOrder.get(),e=>{!e||customElements.get("hc-session-expired")||Oe().catch(()=>{i.sessionExpired.get()&&Ys($r())})})}function wr(i){const e=[];(i.isOrderLevelGiftOptionsEnabled===!0||i.isItemLevelGiftOptionsEnabled===!0)&&e.push(A(()=>import("./checkout-gift-message-D7RbBovf.js"),__vite__mapDeps([14,1,2]),import.meta.url));const t=i.checkoutAgreements;return t?.isEnabled&&(t.agreements?.length??0)>0&&e.push(A(()=>import("./checkout-agreements-bOXDm7gP.js"),__vite__mapDeps([15,1,2]),import.meta.url)),Object.values(i.hyperion?.captcha?.forms??{}).some(s=>s?.isRequired===!0)&&e.push(A(()=>import("./captcha-field-BeKT7OpQ.js"),__vite__mapDeps([0,1,2]),import.meta.url)),Ks()&&e.push(A(()=>import("./hyperion-recaptcha-FamDuGSG.js"),__vite__mapDeps([16,1,2,7]),import.meta.url)),(i.hyperion?.addressFields?.length??0)>0&&e.push(A(()=>import("./address-fields-FMCfn5Eg.js"),__vite__mapDeps([17,1,2]),import.meta.url)),e.push(Xs()),kr(),Promise.all(e)}const Cr=()=>A(()=>import("./runtime-C5x5XXAl.js"),__vite__mapDeps([18,1,2,9,6,7,10,4]),import.meta.url),Sr="(min-width: 1024px)",Ie="rounded-card border border-subtle bg-surface p-4 space-y-3",qe="text-lg font-bold text-heading tracking-tight";class Xt extends x(v){constructor(){super(...arguments),this._wideLayout=null,this._onLayoutChange=()=>{this.requestUpdate()},this._onLoginRequest=async e=>{const t=e.detail,{inlineLogin:r}=await A(async()=>{const{inlineLogin:s}=await import("./login-action-z1-iBV69.js");return{inlineLogin:s}},__vite__mapDeps([19,1,2]),import.meta.url);await r(void 0,typeof t?.rememberMe=="boolean"?{rememberMe:t.rememberMe}:{})}}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),typeof window.matchMedia=="function"&&(this._wideLayout=window.matchMedia(Sr),this._wideLayout.addEventListener("change",this._onLayoutChange))}disconnectedCallback(){this._wideLayout?.removeEventListener("change",this._onLayoutChange),this._wideLayout=null,super.disconnectedCallback()}render(){const e=p(),t=e.isVirtual.get(),r=e.customer.get()!==null,s=this._wideLayout?.matches??!1,n=Ke(e);return a`
            <div class="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 p-4">
                ${s?u:a`<order-summary class="block min-w-0" collapsible></order-summary>`}
                <div class="space-y-6 min-w-0" data-hyperion-checkout-sections>
                    <h1 class="text-3xl font-bold text-heading tracking-tight">
                        ${l("Hyperion_Checkout::checkout_heading")}
                    </h1>
                    <error-banner></error-banner>
                    <section aria-labelledby="hc-email-heading" class=${Ie}>
                        <h2 id="hc-email-heading" class=${qe}>
                            ${r?l("Hyperion_Checkout::signed_in_as"):l("Hyperion_Checkout::contact_heading")}
                        </h2>
                        ${r?a`<p class="text-sm text-muted">${e.email.get()}</p>`:a`<checkout-email class="block" @login-request=${this._onLoginRequest}></checkout-email>`}
                        <hc-slot-outlet name="after-email"></hc-slot-outlet>
                    </section>
                    ${t?null:a`
                              <section aria-labelledby="hc-shipping-heading" class=${Ie}>
                                  <h2 id="hc-shipping-heading" class=${qe}>
                                      ${l("Hyperion_Checkout::shipping_heading")}
                                  </h2>
                                  <checkout-shipping class="block"></checkout-shipping>
                              </section>
                          `}
                    <checkout-gift-message></checkout-gift-message>
                    <section aria-labelledby="hc-payment-heading" class=${Ie}>
                        <h2 id="hc-payment-heading" class=${qe}>
                            ${l("Hyperion_Checkout::payment_heading")}
                        </h2>
                        <checkout-payment class="block"></checkout-payment>
                        <checkout-agreements></checkout-agreements>
                        <hc-slot-outlet name="after-agreements"></hc-slot-outlet>
                        <hc-recaptcha-badge></hc-recaptcha-badge>
                        <hc-order-captcha></hc-order-captcha>
                        <hc-slot-outlet name="before-place-order"></hc-slot-outlet>
                        <hc-section-status section="order"></hc-section-status>
                        <div class="sticky bottom-0 z-10 -mx-4 -mb-4 space-y-3 rounded-b-card border-t border-subtle bg-surface px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:static lg:z-auto lg:mx-0 lg:mb-0 lg:rounded-none lg:px-0 lg:pb-0"
                             data-hyperion-place-order-bar>
                            ${s?u:a`
                                      <p class="flex h-6 items-center justify-between gap-3 text-base font-bold text-heading"
                                         aria-hidden="true"
                                         data-hyperion-place-order-total>
                                          <span>${n?.label??u}</span>
                                          <span>${n?.text??u}</span>
                                      </p>
                                  `}
                            <place-order-button class="block"></place-order-button>
                        </div>
                    </section>
                </div>
                ${s?a`
                          <aside class="min-w-0 self-start" data-hyperion-summary-rail>
                              <order-summary class="block"></order-summary>
                          </aside>
                      `:u}
            </div>
            <loading-overlay></loading-overlay>
        `}}customElements.get("checkout-app")||customElements.define("checkout-app",Xt);const Pr=Object.freeze(Object.defineProperty({__proto__:null,CheckoutApp:Xt,loadExtensionRuntime:Cr,loadOptionalSections:wr},Symbol.toStringTag,{value:"Module"}));export{P as a,je as b,be as c,W as d,x as e,I as f,Ri as g,xi as h,We as i,Pi as j,Pr as k,$r as l,h as n,R as o,Xi as r,Hi as s,At as t,G as v};
//# sourceMappingURL=checkout-app-C48g4hNH.js.map
