const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./captcha-field-CJJhumVt.js","./checkout-noya_W3d.js","./checkout-CENHU6Qv.css","./slot-binding-DWcsZh3k.js","./slots-Capl3wxI.js","./slot-render-DbTLqjRx.js","./context-C-QbALbh.js","./load-script-DNHf_Ah2.js","./shipping-extension-host-CUAjsjl_.js","./call-XdXJcOAH.js","./request-filters-DmXqPEn0.js","./delivery-mode-B0QjccQf.js","./payment-host-rkRJ1aNp.js","./loading-overlay-Dk3NQdrY.js","./checkout-gift-message-CHPGquB7.js","./checkout-agreements-SRZQbzC-.js","./hyperion-recaptcha-DPWX8kCx.js","./address-fields-BdHh43Ed.js","./runtime-DMPaXCk0.js","./login-action-BArSRPN_.js"])))=>i.map(i=>d[i]);
import{S as B,j as Zt,f as es,u as ts,i as v,g as h,A as u,b as a,d as ss,t as l,p as q,s as is,a as De,c as ns,e as ge,r as rs,h as os,k as as,_ as A,o as ls,m as cs,l as ds,n as ne,q as us,v as hs,E as St,w as E,x as ps,y as _s,z as re,B as Ze,C as ms,D as gs,F as At,G as fs,H as bs,I as Ce,J as ys,K as j,L as Et,M as C,N as vs,O as et,P as Be,Q as Se,R as Ve,T as $s,U as xs,V as tt,W as ks,X as ws,Y as U,Z as st,$ as it,a0 as Cs,a1 as Ss,a2 as As,a3 as Es,a4 as Ps,a5 as Hs,a6 as Fs,a7 as Rs,a8 as Os,a9 as Ts,aa as Is,ab as N,ac as qs,ad as Bs,ae as Ms,af as Ns,ag as Ls,ah as Us,ai as Ds,aj as Vs,ak as js,al as Ws,am as Gs,an as zs,ao as Ys,ap as Ks,aq as Xs,ar as Js,as as Qs}from"./checkout-noya_W3d.js";/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const Zs=Symbol("SignalWatcherBrand"),ei=new FinalizationRegistry((({watcher:i,signal:e})=>{i.unwatch(e)})),nt=new WeakMap;function x(i){return i[Zs]===!0?(console.warn("SignalWatcher should not be applied to the same class more than once."),i):class extends i{constructor(){super(...arguments),this._$St=new B.State(0),this._$Si=!1,this._$So=!0,this._$Sh=new Set}_$Sl(){if(this._$Su!==void 0)return;this._$Sv=new B.Computed((()=>{this._$St.get(),super.performUpdate()}));const e=this._$Su=new B.subtle.Watcher((function(){const t=nt.get(this);t!==void 0&&(t._$Si===!1&&t.requestUpdate(),this.watch())}));nt.set(e,this),ei.register(this,{watcher:e,signal:this._$Sv}),e.watch(this._$Sv)}_$Sp(){this._$Su!==void 0&&(this._$Su.unwatch(this._$Sv),this._$Sv=void 0,this._$Su=void 0)}performUpdate(){this.isUpdatePending&&(this._$Sl(),this._$Si=!0,this._$St.set(this._$St.get()+1),this._$Si=!1,this._$Sv.get())}update(e){try{this._$So?(this._$So=!1,super.update(e)):this._$Sh.forEach((t=>t.commit()))}finally{this.isUpdatePending=!1,this._$Sh.clear()}}requestUpdate(e,t,n){this._$So=!0,super.requestUpdate(e,t,n)}connectedCallback(){super.connectedCallback(),this.requestUpdate()}disconnectedCallback(){super.disconnectedCallback(),queueMicrotask((()=>{this.isConnected===!1&&this._$Sp()}))}_(e){this._$Sh.add(e);const t=this._$So;this.requestUpdate(),this._$So=t}m(e){this._$Sh.delete(e)}}}/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const Pt={ATTRIBUTE:1,CHILD:2},je=i=>(...e)=>({_$litDirective$:i,values:e});let We=class{constructor(e){}get _$AU(){return this._$AM._$AU}_$AT(e,t,n){this._$Ct=e,this._$AM=t,this._$Ci=n}_$AS(e,t){return this.update(e,t)}update(e,t){return this.render(...t)}};/**
 * @license
 * Copyright 2020 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const{I:ti}=Zt,rt=i=>i,ot=()=>document.createComment(""),Y=(i,e,t)=>{const n=i._$AA.parentNode,s=e===void 0?i._$AB:e._$AA;if(t===void 0){const r=n.insertBefore(ot(),s),o=n.insertBefore(ot(),s);t=new ti(r,o,i,i.options)}else{const r=t._$AB.nextSibling,o=t._$AM,d=o!==i;if(d){let c;t._$AQ?.(i),t._$AM=i,t._$AP!==void 0&&(c=i._$AU)!==o._$AU&&t._$AP(c)}if(r!==s||d){let c=t._$AA;for(;c!==r;){const _=rt(c).nextSibling;rt(n).insertBefore(c,s),c=_}}}return t},L=(i,e,t=i)=>(i._$AI(e,t),i),si={},Ht=(i,e=si)=>i._$AH=e,ii=i=>i._$AH,Ae=i=>{i._$AR(),i._$AA.remove()};/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */B.State;B.Computed;/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const ni={attribute:!0,type:String,converter:ts,reflect:!1,hasChanged:es},ri=(i=ni,e,t)=>{const{kind:n,metadata:s}=t;let r=globalThis.litPropertyMetadata.get(s);if(r===void 0&&globalThis.litPropertyMetadata.set(s,r=new Map),n==="setter"&&((i=Object.create(i)).wrapped=!0),r.set(t.name,i),n==="accessor"){const{name:o}=t;return{set(d){const c=e.get.call(this);e.set.call(this,d),this.requestUpdate(o,c,i,!0,d)},init(d){return d!==void 0&&this.C(o,void 0,i,d),d}}}if(n==="setter"){const{name:o}=t;return function(d){const c=this[o];e.call(this,d),this.requestUpdate(o,c,i,!0,d)}}throw Error("Unsupported decorator location: "+n)};function p(i){return(e,t)=>typeof t=="object"?ri(i,e,t):((n,s,r)=>{const o=s.hasOwnProperty(r);return s.constructor.createProperty(r,n),o?Object.getOwnPropertyDescriptor(s,r):void 0})(i,e,t)}/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */function P(i){return p({...i,state:!0,attribute:!1})}var oi=Object.defineProperty,ai=(i,e,t,n)=>{for(var s=void 0,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&oi(e,t,s),s};const li=new Set(["order","coupon","contact"]);function at(){const i=q();return i?.hyperion?.cartUrl??i?.cartUrl??""}class Ft extends x(v){constructor(){super(...arguments),this.section="order",this._shown=null,this._waiting=!1,this._waitTimer=null,this._retry=()=>{this._waiting||this._status()?.retry?.()},this._reload=()=>{window.location.reload()}}createRenderRoot(){return this}disconnectedCallback(){super.disconnectedCallback(),this._endWait()}_status(){return h().sectionStatus.get()[this.section]??null}willUpdate(){const e=this._status();if(e===this._shown)return;this._endWait();const t=e?.retryAt===void 0?0:e.retryAt-Date.now();t>0&&(this._waiting=!0,this._waitTimer=setTimeout(()=>{this._waitTimer=null,this._waiting=!1,this.requestUpdate()},t))}render(){const e=this._status();return e===null?u:a`
            <div role=${e.source==="action"?"alert":"status"}
                 tabindex="-1"
                 data-section-status
                 data-kind=${e.kind}
                 class="rounded-md border border-danger/40 bg-danger/5 p-3 flex flex-wrap items-start gap-x-3 gap-y-2 outline-none focus-visible:ring-2 focus-visible:ring-danger">
                <p class="flex-1 text-sm text-error-strong">${e.message}</p>
                ${this._renderAction(e)}
            </div>
        `}updated(){const e=this._status(),t=e!==null&&e!==this._shown;if(this._shown=e,t&&e.source==="action"&&li.has(this.section)){const n=()=>{this.querySelector("[data-section-status]")?.focus()};this.closest("[inert]")!==null?setTimeout(n,0):n()}}_renderAction(e){if(e.kind==="quote-gone")return a`<a href=${at()}
                           data-section-status-action
                           class="text-sm font-medium text-error-strong underline"
                           @click=${ss}>${l("Hyperion_Checkout::return_to_cart")}</a>`;if(e.kind==="stock")return a`<a href=${at()}
                           data-section-status-action
                           class="text-sm font-medium text-error-strong underline">${l("Hyperion_Checkout::error_stock_link")}</a>`;if(e.kind==="blocked")return a`<button type="button"
                                data-section-status-action
                                class="text-sm font-medium text-error-strong underline"
                                @click=${this._reload}>${l("Hyperion_Checkout::reload_page")}</button>`;if(!e.retry)return u;const t=e.kind==="order-unknown"?l("Hyperion_Checkout::check_again"):l("Hyperion_Checkout::retry");return a`<button type="button"
                            data-section-status-action
                            class="text-sm font-medium text-error-strong underline aria-disabled:opacity-50 aria-disabled:no-underline"
                            aria-disabled=${this._waiting?"true":"false"}
                            @click=${this._retry}>${t}</button>`}_endWait(){this._waitTimer!==null&&clearTimeout(this._waitTimer),this._waitTimer=null,this._waiting=!1}}ai([p({type:String})],Ft.prototype,"section");customElements.get("hc-section-status")||customElements.define("hc-section-status",Ft);/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const ci=je(class extends We{constructor(){super(...arguments),this.key=u}render(i,e){return this.key=i,e}update(i,[e,t]){return e!==this.key&&(Ht(i),this.key=e),t}}),Rt=new B.State(!1);let lt=null;function di(){return Rt.get()||customElements.get("hc-captcha")!==void 0}function ui(){lt??=A(()=>import("./captcha-field-CJJhumVt.js"),__vite__mapDeps([0,1,2]),import.meta.url).then(()=>{Rt.set(!0)}).catch(i=>{lt=null,console.error("[hyperion-checkout] the CAPTCHA field failed to load",i)})}const Ot=["pointerdown","keydown","touchstart"];let Tt=!1;const fe=new Set;function hi(){for(const i of Ot)document.addEventListener(i,It,{capture:!0,passive:!0})}function It(){Tt=!0;for(const e of Ot)document.removeEventListener(e,It,!0);const i=Array.from(fe);fe.clear(),i.forEach(e=>e())}function pi(i){return Tt?(i(),()=>{}):(fe.add(i),()=>{fe.delete(i)})}hi();class Ge extends x(v){constructor(){super(...arguments),this._detachField=null,this._attachedField=null,this._cancelMount=null,this._mounted=null,this._onAnswer=e=>{const{detail:t}=e;is(this.formId,t.value),t.value!==""&&De(this.formId,null)}}createRenderRoot(){return this}disconnectedCallback(){super.disconnectedCallback(),this._releaseField(),this._releaseCheckbox()}render(){const e=ns(h(),this.formId),t=q()?.hyperion?.captcha?.refreshUrl??"",n=this._checkboxAction();if(e?.isRequired!==!0&&n===null)return u;const s=e?.isRequired===!0&&di();return e?.isRequired===!0&&!s&&ui(),a`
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
                ${n!==null?ci(n,a`
                    <div class="min-h-[78px]" data-hc-recaptcha-checkbox=${n}></div>
                `):u}
            </div>
        `}updated(){this._syncField(),this._syncCheckbox()}_checkboxAction(){const e=this.recaptchaAction();return e!==null&&rs(e)?.type==="v2-checkbox"?e:null}_syncField(){const e=this.querySelector("hc-captcha");e!==this._attachedField&&(this._releaseField(),e!==null&&(this._attachedField=e,this._detachField=os(this.formId,{refresh:()=>e.refresh(),focus:()=>e.focus()})))}_releaseField(){this._detachField?.(),this._detachField=null,this._attachedField=null}_syncCheckbox(){const e=this.querySelector("[data-hc-recaptcha-checkbox]"),t=e===null?null:this._checkboxAction();this._mounted!==null&&(this._mounted.host!==e||this._mounted.action!==t)&&this._releaseCheckbox(),!(e===null||t===null||this._mounted!==null)&&(this._mounted={action:t,host:e},this._cancelMount=pi(()=>{this._cancelMount=null,cs(t,e).catch(n=>{console.warn("[hyperion-checkout] reCAPTCHA",n)})}))}_releaseCheckbox(){this._cancelMount?.(),this._cancelMount=null,this._mounted!==null&&(as(this._mounted.action,this._mounted.host),this._mounted=null)}}class _i extends Ge{constructor(){super(...arguments),this.formId="user_login"}recaptchaAction(){return"customer_login"}}class mi extends Ge{constructor(){super(...arguments),this.formId="sales_rule_coupon_request"}recaptchaAction(){return"coupon_code"}}class gi extends Ge{constructor(){super(...arguments),this.formId="payment_processing_request"}recaptchaAction(){return ls(h())}}customElements.get("hc-login-captcha")||customElements.define("hc-login-captcha",_i);customElements.get("hc-coupon-captcha")||customElements.define("hc-coupon-captcha",mi);customElements.get("hc-order-captcha")||customElements.define("hc-order-captcha",gi);/**
 * @license
 * Copyright 2018 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const R=i=>i??u;let ct=0;function ye(){return ct+=1,`hc-f${ct}`}function W(i,e){return e===""?i:`${i}-${e}`}var fi=Object.defineProperty,k=(i,e,t,n)=>{for(var s=void 0,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&fi(e,t,s),s};function K(i){return i===""?void 0:i}class $ extends v{constructor(){super(...arguments),this.label="",this.name="",this.value="",this.type="text",this.placeholder="",this.autocomplete="",this.required=!1,this.error="",this.warning="",this.hint="",this.inputmode="",this.idPrefix="",this.capitalize="",this.noSpellcheck=!1,this.enterHint="",this.announce=!1,this._ownIdPrefix=null,this._composing=!1}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-field")}get controlId(){return this.idPrefix!==""?W(this.idPrefix,this.name):(this._ownIdPrefix??=ye(),W(this._ownIdPrefix,this.name))}render(){const e=this.controlId,t=`${e}-msg`,n=this.error||this.warning||this.hint,s=this.error?"error":this.warning?"warning":"hint";return a`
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
                aria-describedby=${R(n?t:void 0)}
                @input=${this._onInput}
                @change=${this._onChange}
                @compositionstart=${this._onCompositionStart}
                @compositionend=${this._onCompositionEnd}
                @blur=${this._onBlur}
            />
            <p id=${t}
               role=${R(this.announce?"alert":void 0)}
               data-tone=${s}
               class="hc-field-message ${this.error?"text-danger":this.warning?"text-warning-strong":"text-muted"}">${n}</p>
        `}_commit(e){e!==this.value&&(this.value=e,this.dispatchEvent(new CustomEvent("value-change",{detail:{value:e,name:this.name},bubbles:!0,composed:!0})))}_onInput(e){this._composing||e.isComposing===!0||this._commit(e.target.value)}_onChange(e){this._composing||this._commit(e.target.value)}_onCompositionStart(){this._composing=!0}_onCompositionEnd(e){this._composing=!1,this._commit(e.target.value)}_onBlur(e){this._composing=!1,this._commit(e.target.value),this.dispatchEvent(new CustomEvent("value-blur",{detail:{value:this.value,name:this.name},bubbles:!0,composed:!0}))}}k([p({type:String})],$.prototype,"label");k([p({type:String})],$.prototype,"name");k([p({type:String})],$.prototype,"value");k([p({type:String})],$.prototype,"type");k([p({type:String})],$.prototype,"placeholder");k([p({type:String})],$.prototype,"autocomplete");k([p({type:Boolean,reflect:!0})],$.prototype,"required");k([p({type:String})],$.prototype,"error");k([p({type:String})],$.prototype,"warning");k([p({type:String})],$.prototype,"hint");k([p({type:String})],$.prototype,"inputmode");k([p({type:String,attribute:"id-prefix"})],$.prototype,"idPrefix");k([p({type:String})],$.prototype,"capitalize");k([p({type:Boolean,attribute:"no-spellcheck"})],$.prototype,"noSpellcheck");k([p({type:String,attribute:"enter-hint"})],$.prototype,"enterHint");k([p({type:Boolean})],$.prototype,"announce");customElements.get("hc-text-input")||customElements.define("hc-text-input",$);var bi=Object.defineProperty,D=(i,e,t,n)=>{for(var s=void 0,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&bi(e,t,s),s};class M extends v{constructor(){super(...arguments),this.variant="primary",this.disabled=!1,this.softDisabled=!1,this.loading=!1,this.type="button",this.label="",this.describedBy=""}createRenderRoot(){return this}render(){const e="inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2",t=this.softDisabled&&!this.disabled&&!this.loading,n={primary:t?"bg-muted text-on-accent":"bg-accent text-on-accent hover:bg-accent/90",secondary:"bg-surface-raised text-brand border border-solid border-subtle hover:bg-subtle",ghost:"bg-transparent text-accent hover:underline"};let s="";this.loading?s="cursor-wait":this.disabled&&(s="opacity-50 cursor-not-allowed");const r=t;return a`
            <button
                type=${this.type}
                ?disabled=${this.disabled}
                aria-disabled=${r?"true":u}
                aria-busy=${this.loading?"true":u}
                aria-describedby=${this.describedBy!==""?this.describedBy:u}
                class="${e} ${n[this.variant]} ${s}"
                @click=${this._onClick}
            >
                ${this.loading?a`<span class="inline-block w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin"></span>`:null}
                ${this.label}
            </button>
        `}_onClick(e){(this.disabled||this.loading)&&(e.preventDefault(),e.stopPropagation())}}D([p({type:String})],M.prototype,"variant");D([p({type:Boolean})],M.prototype,"disabled");D([p({type:Boolean})],M.prototype,"softDisabled");D([p({type:Boolean})],M.prototype,"loading");D([p({type:String})],M.prototype,"type");D([p({type:String})],M.prototype,"label");D([p({type:String,attribute:"described-by"})],M.prototype,"describedBy");customElements.get("hc-button")||customElements.define("hc-button",M);var yi=Object.defineProperty,ve=(i,e,t,n)=>{for(var s=void 0,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&yi(e,t,s),s};class J extends v{constructor(){super(...arguments),this.label="",this.name="",this.checked=!1,this.idPrefix="",this._ownIdPrefix=null}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-field")}get controlId(){return this.idPrefix!==""?W(this.idPrefix,this.name):(this._ownIdPrefix??=ye(),W(this._ownIdPrefix,this.name))}render(){const e=this.controlId;return a`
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
        `}_onChange(e){const t=e.target;this.checked=t.checked,this.dispatchEvent(new CustomEvent("value-change",{detail:{checked:t.checked,name:this.name},bubbles:!0,composed:!0}))}}ve([p({type:String})],J.prototype,"label");ve([p({type:String})],J.prototype,"name");ve([p({type:Boolean})],J.prototype,"checked");ve([p({type:String,attribute:"id-prefix"})],J.prototype,"idPrefix");customElements.get("hc-checkbox")||customElements.define("hc-checkbox",J);var vi=Object.defineProperty,$i=Object.getOwnPropertyDescriptor,qt=i=>{throw TypeError(i)},$e=(i,e,t,n)=>{for(var s=$i(e,t),r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&vi(e,t,s),s},Bt=(i,e,t)=>e.has(i)||qt("Cannot "+t),ee=(i,e,t)=>(Bt(i,e,"read from private field"),t?t.call(i):e.get(i)),te=(i,e,t)=>e.has(i)?qt("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(i):e.set(i,t),se=(i,e,t,n)=>(Bt(i,e,"write to private field"),e.set(i,t),t),oe,ae,le,ce;const xi=800;function Ee(){return q()?.hyperion?.guestCheckoutLoginEnabled!==!1}function ki(){const i=q(),e=i?.hyperion?.forgotPasswordUrl||i?.forgotPasswordUrl||"";return e===""?null:hs(e)}function dt(){const i=q()?.persistenceConfig;return{visible:i?.isRememberMeCheckboxVisible===!0,checked:i?.isRememberMeCheckboxChecked===!0}}const ut="hc-login-form",Pe="user_login";class Q extends x(v){constructor(){super(...arguments),te(this,oe,!1),te(this,ae,!1),te(this,le,!1),te(this,ce,null),this._request=null,this._requestedValue=null,this._checkAfterTyping=ds(e=>{this._checkAvailability(e)},xi)}get _checking(){return ee(this,oe)}set _checking(e){se(this,oe,e)}get _loginOpen(){return ee(this,ae)}set _loginOpen(e){se(this,ae,e)}get _loginBusy(){return ee(this,le)}set _loginBusy(e){se(this,le,e)}get _rememberMe(){return ee(this,ce)}set _rememberMe(e){se(this,ce,e)}connectedCallback(){super.connectedCallback(),this.classList.add("hc-host")}disconnectedCallback(){super.disconnectedCallback(),this._dropPendingCheck(),this._loginBusy=!1}updated(){if(!this._loginBusy)return;const e=h().loginError.get()!==null;(e||ge(Pe)!==null)&&queueMicrotask(()=>this._endFailedLogin(e))}_endFailedLogin(e){this._loginBusy&&(this._loginBusy=!1,e&&(h().password.set(""),this.updateComplete.then(()=>{this.querySelector('input[name="password"]')?.focus({preventScroll:!0})})))}createRenderRoot(){return this}render(){const e=h(),t=e.email.get(),n=e.emailExists.get(),s=e.loginError.get();ge(Pe);const o=e.fieldErrors.get().email??"",d=Ee(),c=d&&n===!0;return a`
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
        `}_renderPasswordForm(e){const t=h(),n=ki();return a`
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
                    ${n!==null?a`<a href=${n}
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
        `:u}_onRememberMeChange(e){e.stopPropagation(),this._rememberMe=e.detail.checked}_onLoginToggle(){this._loginOpen=!this._loginOpen,this._loginOpen&&this.updateComplete.then(()=>{this.querySelector('input[name="password"]')?.focus({preventScroll:!0})})}_onEmailInput(e){const t=h(),n=t.email.get()!==e.detail.value;t.email.set(e.detail.value);const s=ne(e.detail.value);if(s===null&&t.fieldErrors.get().email!==void 0){const r={...t.fieldErrors.get()};delete r.email,t.fieldErrors.set(r)}n&&this._onEmailValueChanged(e.detail.value,s===null)}_onEmailValueChanged(e,t){this._dropPendingCheck();const n=h();n.emailExists.set(!1),this._loginOpen=!1,n.password.get()!==""&&n.password.set(""),n.loginError.get()!==null&&n.loginError.set(null),t&&Ee()&&this._checkAfterTyping(e)}_dropPendingCheck(){this._checkAfterTyping.cancel(),this._request?.abort(),this._request=null,this._requestedValue=null,this._checking=!1}_checkAvailability(e){if(!Ee()||ne(e)!==null)return;const t=h();if(t.email.get()!==e||this._requestedValue===e)return;this._request?.abort();const n=new AbortController;this._request=n,this._requestedValue=e,this._checking=!0,us({customerEmail:e},{signal:n.signal}).then(s=>{n.signal.aborted||t.email.get()!==e||t.emailExists.set(!s)}).catch(()=>{this._request===n&&(this._requestedValue=null)}).finally(()=>{this._request===n&&(this._request=null,this._checking=!1)})}_onEmailBlur(e){const t=h(),n=ne(e.detail.value);if(n){const s={...t.fieldErrors.get()};s.email=l(n),t.fieldErrors.set(s)}this._checkAfterTyping.cancel(),this._checkAvailability(e.detail.value)}_onPasswordInput(e){const t=h();t.password.set(e.detail.value),t.loginError.get()&&t.loginError.set(null)}_onLoginSubmit(e){if(e.preventDefault(),this._loginBusy)return;this._loginBusy=!0,h().loginError.set(null),De(Pe,null);const t=dt(),n=t.visible?{rememberMe:this._rememberMe??t.checked}:{};this.dispatchEvent(new CustomEvent("login-request",{detail:n,bubbles:!0,composed:!0}))}_onContinueAsGuestClick(){const e=h();this._loginOpen=!1,e.emailExists.set(!1),e.password.set(""),e.loginError.set(null)}}oe=new WeakMap;ae=new WeakMap;le=new WeakMap;ce=new WeakMap;$e([P()],Q.prototype,"_checking");$e([P()],Q.prototype,"_loginOpen");$e([P()],Q.prototype,"_loginBusy");$e([P()],Q.prototype,"_rememberMe");customElements.get("checkout-email")||customElements.define("checkout-email",Q);/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */class Me extends We{constructor(e){if(super(e),this.it=u,e.type!==Pt.CHILD)throw Error(this.constructor.directiveName+"() can only be used in child bindings")}render(e){if(e===u||e==null)return this._t=void 0,this.it=e;if(e===St)return e;if(typeof e!="string")throw Error(this.constructor.directiveName+"() called with a non-string value");if(e===this.it)return this._t;this.it=e;const t=[e];return t.raw=t,this._t={_$litType$:this.constructor.resultType,strings:t,values:[]}}}Me.directiveName="unsafeHTML",Me.resultType=1;const wi=je(Me),Ci=["p","br","strong","em","b","i","u","ul","ol","li","a","span","div","h1","h2","h3","h4","h5","h6"],Si=["href","title","rel","target"],Ai=["http:","https:","mailto:","tel:"],Mt=new Set(["script","style","template","noscript","iframe","object","embed","svg","math","textarea","title","head"]);function Nt(i){const e=new DOMParser().parseFromString(`<div>${i}</div>`,"text/html");return{doc:e,root:e.body.firstElementChild}}function Ei(i,e){try{return e.has(new URL(i,window.location.origin).protocol)}catch{return!1}}function Pi(i,e,t){for(const o of Array.from(i.attributes)){const d=o.name.toLowerCase();t.linkAttributes.has(d)&&e.setAttribute(d,o.value)}const n=e.getAttribute("href")??"";n&&!Ei(n.trim(),t.linkProtocols)&&e.removeAttribute("href");const s=e.getAttribute("target");s!==null&&s!=="_blank"&&e.removeAttribute("target");const r=e.getAttribute("href")??"";(/^https?:/i.test(r)||e.getAttribute("target")==="_blank")&&e.setAttribute("rel","noopener noreferrer")}function Ne(i,e,t,n){e.childNodes.forEach(s=>{if(s.nodeType===3){t.appendChild(i.createTextNode(s.textContent??""));return}if(s.nodeType!==1)return;const r=s,o=r.tagName.toLowerCase();if(Mt.has(o))return;if(!n.tags.has(o)){Ne(i,r,t,n);return}const d=i.createElement(o);o==="a"&&Pi(r,d,n),Ne(i,r,d,n),t.appendChild(d)})}function Hi(i,e={}){const{doc:t,root:n}=Nt(String(i??""));if(!n)return"";const s=t.createElement("div");return Ne(t,n,s,{tags:new Set(e.tags??Ci),linkAttributes:new Set(e.linkAttributes??Si),linkProtocols:new Set(e.linkProtocols??Ai)}),s.innerHTML}function Fi(i){const{doc:e,root:t}=Nt(String(i??""));return t?(t.querySelectorAll(Array.from(Mt).join(",")).forEach(n=>n.remove()),t.querySelectorAll("br").forEach(n=>n.replaceWith(e.createTextNode(", "))),(t.textContent??"").replace(/\s+/g," ").replace(/ ,/g,",").trim()):""}function Ri(i){return Hi(i)}class Oi extends HTMLElement{constructor(){super(...arguments),this.unbind=null}connectedCallback(){this.hidden=this.childElementCount===0,(q()?.hyperion?.extensions?.length??0)!==0&&A(()=>import("./slot-binding-DWcsZh3k.js"),__vite__mapDeps([3,4,1,2,5,6,7]),import.meta.url).then(e=>{this.isConnected&&this.unbind===null&&(this.unbind=e.bindSlotOutlet(this))}).catch(e=>{console.error("[hyperion-checkout] a checkout slot could not be bound",e)})}disconnectedCallback(){this.unbind?.(),this.unbind=null}}customElements.get("hc-slot-outlet")||customElements.define("hc-slot-outlet",Oi);const G=new B.State(0);function Ti(){G.set(G.get()+1)}var Ii=Object.defineProperty,O=(i,e,t,n)=>{for(var s=void 0,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&Ii(e,t,s),s};class H extends v{constructor(){super(...arguments),this.label="",this.name="",this.value="",this.options=[],this.required=!1,this.error="",this.hint="",this.placeholder="",this.autocomplete="",this.idPrefix="",this._ownIdPrefix=null}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-field")}get controlId(){return this.idPrefix!==""?W(this.idPrefix,this.name):(this._ownIdPrefix??=ye(),W(this._ownIdPrefix,this.name))}render(){const e=this.controlId,t=`${e}-msg`,n=this.error||this.hint,s=this.options.findIndex(r=>!r.separator&&r.value===this.value);return a`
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
                aria-describedby=${R(n?t:void 0)}
                @change=${this._onChange}
                @blur=${this._onBlur}
            >
                ${this.placeholder?a`<option value="" ?selected=${s===-1}>${this.placeholder}</option>`:u}
                ${this.options.map((r,o)=>r.separator?a`<option disabled>${r.label}</option>`:a`
                          <option value=${r.value} ?selected=${o===s}>
                              ${r.label}
                          </option>
                      `)}
            </select>
            <p id=${t}
               data-tone=${this.hint&&!this.error?"hint":"error"}
               class="hc-field-message ${this.hint&&!this.error?"text-muted":"text-danger"}">${n}</p>
        `}updated(){const e=this.querySelector("select");e===null||e.value===this.value||(e.value=this.value,e.value!==this.value&&this.placeholder&&(e.value=""))}_onChange(e){const t=e.target;t.value!==this.value&&(this.value=t.value,this.dispatchEvent(new CustomEvent("value-change",{detail:{value:t.value,name:this.name},bubbles:!0,composed:!0})))}_onBlur(){this.dispatchEvent(new CustomEvent("value-blur",{detail:{value:this.value,name:this.name},bubbles:!0,composed:!0}))}}O([p({type:String})],H.prototype,"label");O([p({type:String})],H.prototype,"name");O([p({type:String})],H.prototype,"value");O([p({type:Array})],H.prototype,"options");O([p({type:Boolean,reflect:!0})],H.prototype,"required");O([p({type:String})],H.prototype,"error");O([p({type:String})],H.prototype,"hint");O([p({type:String})],H.prototype,"placeholder");O([p({type:String})],H.prototype,"autocomplete");O([p({type:String,attribute:"id-prefix"})],H.prototype,"idPrefix");customElements.get("hc-select-input")||customElements.define("hc-select-input",H);var qi=Object.defineProperty,Bi=Object.getOwnPropertyDescriptor,Lt=i=>{throw TypeError(i)},z=(i,e,t,n)=>{for(var s=n>1?void 0:n?Bi(e,t):e,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=(n?o(e,t,s):o(s))||s);return n&&s&&qi(e,t,s),s},Ut=(i,e,t)=>e.has(i)||Lt("Cannot "+t),He=(i,e,t)=>(Ut(i,e,"read from private field"),t?t.call(i):e.get(i)),Fe=(i,e,t)=>e.has(i)?Lt("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(i):e.set(i,t),Re=(i,e,t,n)=>(Ut(i,e,"write to private field"),e.set(i,t),t),de,ue,he;const Le=At;function ht(){const i=E().directoryData;if(!i||typeof i!="object")return[];const e=[];for(const[t,n]of Object.entries(i)){if(!n||typeof n!="object")continue;const s=n,r=typeof s.name=="string"?s.name:t;e.push({id:t,name:r,is_region_required:s.is_region_required===!0,is_region_visible:s.is_region_visible!==!1})}return e.sort((t,n)=>t.name.localeCompare(n.name)),e}const Mi="─".repeat(10);function Ni(i){const e=i.map(n=>({value:n.id,label:n.name})),t=[];for(const n of E().hyperion?.topDestinations??[]){const s=i.find(r=>r.id===n);s&&!t.some(r=>r.value===n)&&t.push({value:s.id,label:s.name})}return t.length===0?e:[...t,{value:"",label:Mi,separator:!0},...e]}function ie(i){return i===""?[]:fs(Le().directoryData,i)}function pt(i,e){return i.trim().toLocaleLowerCase()===e.trim().toLocaleLowerCase()}class V extends x(v){constructor(){super(...arguments),this.mode="shipping",this.value=null,this.showSaveInAddressBook=!1,Fe(this,de,{}),Fe(this,ue,{}),Fe(this,he,!1),this._validationBaseline=0}get _local(){return He(this,de)}set _local(e){Re(this,de,e)}get _touched(){return He(this,ue)}set _touched(e){Re(this,ue,e)}get _revealAll(){return He(this,he)}set _revealAll(e){Re(this,he,e)}createRenderRoot(){return this}willUpdate(e){e.has("value")&&this.value&&(this._local={...this.value}),(e.has("value")||e.has("showSaveInAddressBook"))&&this._initSaveInAddressBook(),!this._revealAll&&G.get()>this._validationBaseline&&(this._revealAll=!0)}connectedCallback(){super.connectedCallback(),this.classList.add("hc-host"),this._validationBaseline=G.get(),this.value&&Object.keys(this._local).length===0&&(this._local={...this.value});let e=!1;if(!this._local.country_id){const t=E().defaultCountryId;this._local={...this._local,country_id:t},e=!0}this._initSaveInAddressBook()&&(e=!0),e&&this._emit()}_initSaveInAddressBook(){if(typeof this._local.save_in_address_book=="boolean")return!1;const e=this._local.id!=null&&this._local.id!=="";return this._local={...this._local,save_in_address_book:this.showSaveInAddressBook&&!e},!0}get _idPrefix(){return`hc-${this.mode}`}_token(e){return`${this.mode} ${e}`}_lastTextField(e,t){return e.showVat?"vat_id":e.showFax!=="no"?"fax":e.showTelephone!=="no"?"telephone":t?"region":"city"}render(){const e=Le(),t=ht(),n=this._local.country_id??"",s=ie(n),r=t.find(S=>S.id===n),o=ps(n,e),d=s.length>0,c=r?.is_region_required===!0,_=r?.is_region_visible!==!1,m=this._idPrefix,b=this._lastTextField(e,_&&!d),f=S=>S===b?"":"next",y=this._local.street??[],g=[];for(let S=0;S<e.streetLines;S++)g.push(y[S]??"");const w=_s();return a`
            <div class="hc-fields">
                ${this._renderNameField("prefix",w.prefix,"honorific-prefix")}
                <div class="hc-field-row hc-field-row-2">
                    <hc-text-input
                        label=${l("Hyperion_Checkout::firstname_label")}
                        name="firstname"
                        id-prefix=${m}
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
                        id-prefix=${m}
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
                              id-prefix=${m}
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
                    id-prefix=${m}
                    autocomplete=${this._token("country")}
                    .options=${Ni(t)}
                    .value=${n}
                    .required=${!0}
                    .error=${this._errorFor("country_id",!0)}
                    @value-change=${this._onCountryChange}
                    @value-blur=${this._onBlur}
                ></hc-select-input>

                ${g.map((S,F)=>a`
                        <hc-text-input
                            label=${F===0?l("Hyperion_Checkout::street_label_primary"):l("Hyperion_Checkout::street_label_additional",{n:String(F+1)})}
                            name=${`street_${F}`}
                            id-prefix=${m}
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
                        id-prefix=${m}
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
                        id-prefix=${m}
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
                              id-prefix=${m}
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
                              id-prefix=${m}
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
                              id-prefix=${m}
                              .noSpellcheck=${!0}
                              .value=${this._local.vat_id??""}
                              @value-change=${this._onFieldChange}
                          ></hc-text-input>
                      `:u}

                ${re.get()?.render(this._declaredFieldsHost())??u}

                ${this.showSaveInAddressBook?a`
                          <hc-checkbox
                              name="save_in_address_book"
                              id-prefix=${m}
                              label=${l("Hyperion_Checkout::save_in_address_book")}
                              .checked=${this._local.save_in_address_book===!0}
                              @value-change=${this._onSaveToggle}
                          ></hc-checkbox>
                      `:u}
            </div>
        `}_renderRegion(e,t,n,s,r){if(!n)return a`<div class="hc-field-placeholder" aria-hidden="true" data-hyperion-region-placeholder></div>`;const o=this._regionError(s);return e.length>0?a`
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
                enter-hint=${r}
                .value=${this._regionText()}
                .required=${t}
                .error=${o}
                @value-change=${this._onFieldChange}
                @value-blur=${this._onBlur}
            ></hc-text-input>
        `}_regionText(){const e=this._local.region;return typeof e=="string"?e:Ze(this._local)}_renderNameField(e,t,n){if(t.show==="no")return u;const s=t.show==="req",r=l(`Hyperion_Checkout::${e}_label`),o=this._local[e]??"",d=t.options??[];if(d.length>0){const c=d.includes(o)||o===""?d:[o,...d];return a`
                <div class="md:max-w-xs">
                    <hc-select-input
                        label=${r}
                        name=${e}
                        id-prefix=${this._idPrefix}
                        autocomplete=${this._token(n)}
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
                    label=${r}
                    name=${e}
                    id-prefix=${this._idPrefix}
                    autocomplete=${this._token(n)}
                    capitalize=${e==="middlename"?"words":""}
                    enter-hint="next"
                    .value=${o}
                    .required=${s}
                    .error=${this._errorFor(e,s)}
                    @value-change=${this._onFieldChange}
                    @value-blur=${this._onBlur}
                ></hc-text-input>
            </div>
        `}_onNameSelectChange(e){this._touched={...this._touched,[e.detail.name]:!0},this._onFieldChange(e)}_declaredFieldsHost(){const e=this;return{mode:this.mode,idPrefix:this._idPrefix,get address(){return e._local},isTouched:t=>this._revealAll||this._touched[t]===!0,touch:t=>{this._touched[t]!==!0&&(this._touched={...this._touched,[t]:!0})},change:t=>{this._local=t,this._emit()}}}_errorFor(e,t=!1){if(!(this._revealAll||this._touched[e]===!0))return"";if(e==="street"){const r=this._local.street??[];return!r[0]||r[0].trim().length===0?l("Hyperion_Checkout::validation_required"):""}if(!t)return"";const s=this._local[e];return s==null?l("Hyperion_Checkout::validation_required"):typeof s=="string"&&s.trim().length===0?l("Hyperion_Checkout::validation_required"):""}_warningFor(e){if(e!=="postcode"||!(this._revealAll||this._touched[e]===!0))return"";const n=ms(this._local.postcode,this._local.country_id??"",Le());return n===null?"":l("Hyperion_Checkout::validation_postcode",{example:n.examples.join(", ")})}_onFieldChange(e){this._local={...this._local,[e.detail.name]:e.detail.value},this._emit()}_onStreetChange(e){const n=e.target.getAttribute("data-index"),s=n?Number(n):0,r=[...this._local.street??[]];for(;r.length<s+1;)r.push("");r[s]=e.detail.value,this._local={...this._local,street:r},this._emit()}_regionError(e){return(this._revealAll||this._touched.region_id===!0||this._touched.region===!0)&&gs(this._local,e)?l("Hyperion_Checkout::validation_required"):""}_onCountryChange(e){const t=e.detail.value,n=this._local.country_id??"";if(t===n)return;const r=ht().find(_=>_.id===t)?.is_region_visible!==!1&&ie(n).length===0?Ze(this._local):"",o=ie(t);let d=null,c=null;if(r!=="")if(o.length===0)c=r;else{const _=o.find(m=>pt(m.name,r)||m.code!==""&&pt(m.code,r));_&&(d=String(_.id),c={region:_.name,region_code:_.code,region_id:Number(_.id)})}this._touched={...this._touched,country_id:!0},this._local={...this._local,country_id:t,region_id:d,region:c},this._emit()}_onRegionSelectChange(e){const n=ie(this._local.country_id??"").find(s=>String(s.id)===e.detail.value);this._touched={...this._touched,region_id:!0},this._local={...this._local,region_id:e.detail.value,region:n?{region:n.name,region_code:n.code,region_id:Number(n.id)}:null},this._emit()}_onBlur(e){const t=e.detail.name.startsWith("street_")?"street":e.detail.name;this._touched[t]!==!0&&(this._touched={...this._touched,[t]:!0})}_onSaveToggle(e){this._local={...this._local,save_in_address_book:e.detail.checked},this._emit()}_emit(){this.dispatchEvent(new CustomEvent("address-change",{detail:this._local,bubbles:!0,composed:!0}))}}de=new WeakMap;ue=new WeakMap;he=new WeakMap;z([p({type:String})],V.prototype,"mode",2);z([p({type:Object})],V.prototype,"value",2);z([p({type:Boolean})],V.prototype,"showSaveInAddressBook",2);z([P()],V.prototype,"_local",1);z([P()],V.prototype,"_touched",1);z([P()],V.prototype,"_revealAll",1);customElements.get("address-form")||customElements.define("address-form",V);var Li=Object.defineProperty,Ui=(i,e,t,n)=>{for(var s=void 0,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&Li(e,t,s),s};function Di(i){const e=q(),t=e?.directoryData?.[i],n=t&&typeof t=="object"?t.name:null;if(typeof n=="string"&&n!=="")return n;try{const s=(e?.hyperion?.locale??"en").replace("_","-");return new Intl.DisplayNames([s],{type:"region"}).of(i)??i}catch{return i}}class Dt extends v{createRenderRoot(){return this}render(){const e=this.address,t=e.street.filter(s=>s.trim().length>0).join(", "),n=typeof e.region=="object"&&e.region?.region?e.region.region:"";return a`
            <div class="text-sm text-brand space-y-0.5">
                <p class="font-semibold">${bs(e)}</p>
                ${e.company?a`<p>${e.company}</p>`:null}
                <p>${t}</p>
                <p>
                    ${[e.city,n,e.postcode].filter(Boolean).join(", ")}
                </p>
                <p>${Di(e.country_id)}</p>
                ${e.telephone?a`<p>${e.telephone}</p>`:null}
            </div>
        `}}Ui([p({type:Object})],Dt.prototype,"address");customElements.get("address-card")||customElements.define("address-card",Dt);var Vi=Object.defineProperty,ji=Object.getOwnPropertyDescriptor,Vt=i=>{throw TypeError(i)},ze=(i,e,t,n)=>{for(var s=n>1?void 0:n?ji(e,t):e,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=(n?o(e,t,s):o(s))||s);return n&&s&&Vi(e,t,s),s},jt=(i,e,t)=>e.has(i)||Vt("Cannot "+t),Wi=(i,e,t)=>(jt(i,e,"read from private field"),t?t.call(i):e.get(i)),Gi=(i,e,t)=>e.has(i)?Vt("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(i):e.set(i,t),zi=(i,e,t,n)=>(jt(i,e,"write to private field"),e.set(i,t),t),pe;const Yi={firstname:"Hyperion_Checkout::firstname_label",lastname:"Hyperion_Checkout::lastname_label",prefix:"Hyperion_Checkout::prefix_label",middlename:"Hyperion_Checkout::middlename_label",suffix:"Hyperion_Checkout::suffix_label",company:"Hyperion_Checkout::company_label",country_id:"Hyperion_Checkout::country_label",street:"Hyperion_Checkout::street_label_primary",postcode:"Hyperion_Checkout::postcode_label",city:"Hyperion_Checkout::city_label",region:"Hyperion_Checkout::region_label",telephone:"Hyperion_Checkout::telephone_label",fax:"Hyperion_Checkout::fax_label"};function T(i){return i!==null&&i.id!=null&&i.id!==""}class xe extends x(v){constructor(){super(...arguments),this.mode="shipping",Gi(this,pe,!1),this._newAddressSeed=null,this._previous=null,this._openedAtConnect=!1,this._touched={},this._validationBaseline=0,this._orderValues=new Map,this._openNewForm=()=>{this._beginNewAddress(null)},this._closeNewForm=()=>{this._openedAtConnect=!1;const e=this._previous??this._firstUsable();this._showNewForm=!1,this._newAddressSeed=null,e!==null?this._selectSaved(e):this._clearSelection()}}get _showNewForm(){return Wi(this,pe)}set _showNewForm(e){zi(this,pe,e)}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-host"),this._validationBaseline=G.get(),this._adoptInitialState()}_adoptInitialState(){if(h().savedAddresses.get().length===0)return;const n=this._currentAddress(),s=n!==null&&T(n)&&!Ce(n.country_id);if(n!==null&&!s){T(n)||(this._showNewForm=!0,this._openedAtConnect=!0);return}const r=this._firstUsable();if(r){this._selectSaved(r);return}n!==null&&this._clearSelection(),this._showNewForm=!0,this._openedAtConnect=!0}_firstUsable(){return h().savedAddresses.get().find(e=>Ce(e.country_id))??null}willUpdate(){this._openedAtConnect&&T(this._currentAddress())&&(this._showNewForm=!1,this._newAddressSeed=null,this._openedAtConnect=!1)}render(){const e=h(),t=e.savedAddresses.get(),n=this.mode==="shipping"?e.selectedShippingAddressId.get():e.selectedBillingAddressId.get();if(t.length===0)return a`
                <address-form
                    mode=${this.mode}
                    .showSaveInAddressBook=${!0}
                    .value=${this._seedForNewAddress()}
                    @address-change=${this._onNewAddressChange}
                ></address-form>
            `;const s=At(),r=re.get(),o=this._currentAddress(),d=r!==null&&!this._showNewForm&&o!==null&&T(o)?r.render(this._orderFieldsHost(o)):u;return a`
            <div>
                <div class="hc-field-row hc-field-row-2"
                     role="radiogroup"
                     aria-label=${this.mode==="shipping"?l("Hyperion_Checkout::shipping_address_heading"):l("Hyperion_Checkout::billing_address_heading")}>
                    ${t.map(c=>Ce(c.country_id,s.directoryData)?this._renderCard(c,n,this._missingOfSaved(c,s)):this._renderUnavailableCard(c))}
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
        `}_renderCard(e,t,n){const s=e.id??"",r=s===t&&!this._showNewForm;return a`
            <div class="flex flex-col" data-hyperion-address-card=${s}>
                <label class="flex flex-1 items-start gap-3 rounded-lg border p-3 cursor-pointer ${r?"border-accent bg-accent/5":"border-subtle bg-surface hover:border-accent"}">
                    <input
                        type="radio"
                        name="saved-${this.mode}-address"
                        class="mt-0.5 h-4 w-4 text-accent focus:ring-2 focus:ring-accent"
                        .checked=${r}
                        @change=${()=>this._selectSaved(e)}
                    />
                    <span class="flex-1">
                        <address-card .address=${e}></address-card>
                        ${n.length>0?a`<span class="mt-2 block text-sm text-error-strong" data-hyperion-address-incomplete>
                                  ${l("Hyperion_Checkout::address_incomplete_notice",{fields:this._fieldNames(n)})}
                              </span>`:u}
                    </span>
                </label>
                ${n.length>0&&!this._showNewForm?a`
                          <div class="mt-1">
                              <hc-button variant="ghost"
                                         .label=${l("Hyperion_Checkout::address_edit")}
                                         data-hyperion-address-edit
                                         @click=${()=>this._editSaved(e)}></hc-button>
                          </div>
                      `:u}
            </div>
        `}_renderUnavailableCard(e){const t=e.id??"",n=`hc-${this.mode}-address-${t}-unavailable`;return a`
            <div data-hyperion-address-card=${t} data-hyperion-address-unavailable>
                <label class="flex h-full items-start gap-3 rounded-lg border border-subtle bg-surface-raised p-3 cursor-default">
                    <input
                        type="radio"
                        name="saved-${this.mode}-address"
                        class="mt-0.5 h-4 w-4 text-accent"
                        .checked=${!1}
                        disabled
                        aria-describedby=${n}
                    />
                    <span class="flex-1">
                        <address-card .address=${e}></address-card>
                        <span id=${n} class="mt-2 block text-sm text-muted">
                            ${l(this.mode==="shipping"?"Hyperion_Checkout::address_country_not_shipped":"Hyperion_Checkout::address_country_not_billed")}
                        </span>
                    </span>
                </label>
            </div>
        `}_fieldNames(e){const t=re.get();return e.map(n=>{const s=Yi[n];return s?l(s):t?.describe(n)?.label??n}).join(", ")}_missingOfSaved(e,t){const n=re.get();return ys(e,t,this.mode).filter(s=>n?.describe(s)?.orderOnly!==!0)}_held(e){const t=this._currentAddress();if(t!==null&&T(t)&&String(t.id)===String(e.id))return t;const n=this._orderValues.get(String(e.id));return n===void 0?e:{...e,extension_attributes:{...e.extension_attributes??{},...n}}}_orderFieldsHost(e){const t=G.get()>this._validationBaseline,n=this;return{mode:this.mode,idPrefix:`hc-saved-${this.mode}`,orderOnly:!0,get address(){return n._currentAddress()??e},isTouched:s=>t||this._touched[s]===!0,touch:s=>{this._touched[s]!==!0&&(this._touched={...this._touched,[s]:!0})},change:s=>this._completeSaved(s)}}_completeSaved(e){if(!T(e))return;const t=h();this._orderValues.set(String(e.id),{...e.extension_attributes??{}}),this.mode==="shipping"?t.shippingAddress.set(e):t.billingAddress.set(e),this.dispatchEvent(new CustomEvent("address-change",{detail:e,bubbles:!0,composed:!0}))}_currentAddress(){const e=h();return this.mode==="shipping"?e.shippingAddress.get():e.billingAddress.get()}_seedForNewAddress(){if(this._newAddressSeed===null){const t=h().customer.get(),n=this._currentAddress();this._newAddressSeed=n!==null&&!T(n)?n:{country_id:E().defaultCountryId,street:[],city:"",firstname:t?.firstname??"",lastname:t?.lastname??"",telephone:n?.telephone??""}}return this._newAddressSeed}_beginNewAddress(e){this._openedAtConnect=!1;const t=this._currentAddress();this._previous=T(t)?t:this._previous,this._newAddressSeed=e,this._showNewForm=!0,this.mode==="shipping"&&h().estimateState.set("idle")}_editSaved(e){const t={...this._held(e)};delete t.id,delete t.customer_id,delete t.default_shipping,delete t.default_billing,delete t.inline,this._beginNewAddress(t)}_selectSaved(e){this._openedAtConnect=!1;const t=h(),n=this._currentAddress();n!==null&&T(n)&&n.extension_attributes!==void 0&&this._orderValues.set(String(n.id),{...n.extension_attributes});const s=this._held(e);this._showNewForm=!1,this._newAddressSeed=null,this._previous=null,this._touched={},this.mode==="shipping"?(t.selectedShippingAddressId.set(s.id??null),t.shippingAddress.set(s)):(t.selectedBillingAddressId.set(s.id??null),t.billingAddress.set(s)),this.dispatchEvent(new CustomEvent("saved-address-select",{detail:{address:s,mode:this.mode},bubbles:!0,composed:!0}))}_clearSelection(){const e=h();this.mode==="shipping"?(e.selectedShippingAddressId.set(null),e.shippingAddress.set(null)):(e.selectedBillingAddressId.set(null),e.billingAddress.set(null))}_onNewAddressChange(e){const t=h(),n={...e.detail};delete n.id,delete n.customer_id,this.mode==="shipping"?(t.selectedShippingAddressId.set(null),t.shippingAddress.set(n)):(t.selectedBillingAddressId.set(null),t.billingAddress.set(n))}}pe=new WeakMap;ze([p({type:String})],xe.prototype,"mode",2);ze([P()],xe.prototype,"_showNewForm",1);ze([P()],xe.prototype,"_touched",2);customElements.get("address-selector")||customElements.define("address-selector",xe);/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const _t=(i,e,t)=>{const n=new Map;for(let s=e;s<=t;s++)n.set(i[s],s);return n},be=je(class extends We{constructor(i){if(super(i),i.type!==Pt.CHILD)throw Error("repeat() can only be used in text expressions")}dt(i,e,t){let n;t===void 0?t=e:e!==void 0&&(n=e);const s=[],r=[];let o=0;for(const d of i)s[o]=n?n(d,o):o,r[o]=t(d,o),o++;return{values:r,keys:s}}render(i,e,t){return this.dt(i,e,t).values}update(i,[e,t,n]){const s=ii(i),{values:r,keys:o}=this.dt(e,t,n);if(!Array.isArray(s))return this.ut=o,r;const d=this.ut??=[],c=[];let _,m,b=0,f=s.length-1,y=0,g=r.length-1;for(;b<=f&&y<=g;)if(s[b]===null)b++;else if(s[f]===null)f--;else if(d[b]===o[y])c[y]=L(s[b],r[y]),b++,y++;else if(d[f]===o[g])c[g]=L(s[f],r[g]),f--,g--;else if(d[b]===o[g])c[g]=L(s[b],r[g]),Y(i,c[g+1],s[b]),b++,g--;else if(d[f]===o[y])c[y]=L(s[f],r[y]),Y(i,s[b],s[f]),f--,y++;else if(_===void 0&&(_=_t(o,y,g),m=_t(d,b,f)),_.has(d[b]))if(_.has(d[f])){const w=m.get(o[y]),S=w!==void 0?s[w]:null;if(S===null){const F=Y(i,s[b]);L(F,r[y]),c[y]=F}else c[y]=L(S,r[y]),Y(i,s[b],S),s[w]=null;y++}else Ae(s[f]),f--;else Ae(s[b]),b++;for(;y<=g;){const w=Y(i,c[g+1]);L(w,r[y]),c[y++]=w}for(;b<=f;){const w=s[b++];w!==null&&Ae(w)}return this.ut=o,Ht(i,c),St}});function I(i,e){const t=typeof i=="string"?Number(i):i;if(!Number.isFinite(t))return e.pattern.replace("%s","");const n=e.integerRequired?0:Math.max(0,e.requiredPrecision??e.precision??2),s=Math.abs(t).toFixed(n),[r,o=""]=s.split("."),d=e.groupLength>0?e.groupLength:3,c=(r??"0").split("").reverse(),_=[];for(let f=0;f<c.length;f+=d)_.push(c.slice(f,f+d).reverse().join(""));_.reverse();let m=_.join(e.groupSymbol);o.length>0&&(m=`${m}${e.decimalSymbol}${o}`);const b=e.pattern.replace("%s",m);return t<0?`-${b}`:b}var Ki=Object.defineProperty,ke=(i,e,t,n)=>{for(var s=void 0,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&Ki(e,t,s),s};function Ue(i){return i.available!==!1&&!!i.method_code}class Z extends v{constructor(){super(...arguments),this.selected=!1,this.disabled=!1,this.grouped=!1}createRenderRoot(){return this}render(){const e=this.method;if(!Ue(e))return this._renderError(e);const n=`hc-ship-${e.carrier_code}-${e.method_code}`,s=this.selected,r=s&&(E().hyperion?.shippingExtensions?.length??0)>0;return a`
            <label for=${n}
                   class="flex items-start justify-between gap-3 rounded-control border p-3 ${this.disabled?"cursor-default":"cursor-pointer"} ${s?"border-accent bg-accent/5":"border-subtle hover:border-accent bg-surface"}">
                <span class="flex min-w-0 items-start gap-3">
                    <input
                        id=${n}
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
            ${r?a`<shipping-extension-host placement="below-method"
                                                data-shipping-method-extension
                                                .carrier=${e.carrier_code}
                                                .method=${e.method_code}></shipping-extension-host>`:u}
        `}_renderError(e){const t=`hc-ship-${e.carrier_code}-unavailable`,n=e.error_message;return a`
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
                    aria-describedby=${n?`${t}-message`:u}
                />
                <span class="block min-w-0">
                    <span class="block text-sm font-medium text-brand" data-shipping-method-title>${e.carrier_title}</span>
                    ${n?a`<span id="${t}-message" class="block text-xs text-danger mt-0.5">${n}</span>`:u}
                </span>
            </label>
        `}_priceLabel(e){const t=E(),n=j(),s=Number(e.price_incl_tax??e.amount??0),r=Number(e.price_excl_tax??e.amount??0);if(t.isDisplayShippingBothPrices&&s!==r)return l("Hyperion_Checkout::shipping_price_both",{excl:I(r,n),incl:I(s,n)});const o=t.isDisplayShippingPriceExclTax?r:s;return o===0?l("Hyperion_Checkout::shipping_free"):I(o,n)}_onSelect(){this.dispatchEvent(new CustomEvent("method-select",{detail:{carrier_code:this.method.carrier_code,method_code:this.method.method_code},bubbles:!0,composed:!0}))}}ke([p({type:Object})],Z.prototype,"method");ke([p({type:Boolean})],Z.prototype,"selected");ke([p({type:Boolean})],Z.prototype,"disabled");ke([p({type:Boolean})],Z.prototype,"grouped");customElements.get("shipping-method-row")||customElements.define("shipping-method-row",Z);function Xi(i){const e=new Map;for(const s of i)Ue(s)&&e.set(s.carrier_code,(e.get(s.carrier_code)??0)+1);const t=new Set,n=[];for(const s of i){const r=Ue(s)&&(e.get(s.carrier_code)??0)>1;r&&!t.has(s.carrier_code)&&(t.add(s.carrier_code),n.push({key:`carrier:${s.carrier_code}`,heading:s.carrier_title})),n.push({key:`rate:${s.carrier_code}:${s.method_code}`,method:s,grouped:r})}return n}class Ji extends x(v){createRenderRoot(){return this}render(){const e=h(),t=e.estimateState.get(),n=t==="idle"||t==="error"?[]:e.availableShippingMethods.get(),s=t==="loading",r=Et(e);let o="";return s?o=l(n.length>0?"Hyperion_Checkout::shipping_updating":"Hyperion_Checkout::shipping_calculating"):r&&(o=l("Hyperion_Checkout::shipping_none_available")),a`
            <div class="min-h-[6.25rem] space-y-2" data-estimate-state=${t}>
                ${t==="idle"?a`<p class="text-sm text-muted" data-shipping-methods-idle>
                          ${l("Hyperion_Checkout::shipping_waiting_for_address")}
                      </p>`:u}
                ${s&&n.length===0?a`
                          <div class="space-y-2" aria-hidden="true" data-shipping-methods-loading>
                              <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse"></div>
                              <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse"></div>
                          </div>
                      `:u}
                ${r?a`<p class="text-sm text-danger" data-shipping-methods-none>
                          ${l("Hyperion_Checkout::shipping_none_available")}
                      </p>`:u}
                ${n.length>0?this._renderRows(n,s):u}
                <hc-section-status section="shipping-methods"></hc-section-status>
            </div>
            <p class="sr-only" role="status" data-shipping-methods-progress>${o}</p>
        `}_renderRows(e,t){const n=h().selectedShippingMethod.get();return a`
            <div role="radiogroup"
                 aria-label=${l("Hyperion_Checkout::shipping_method_aria")}
                 aria-busy=${t?"true":u}
                 class="space-y-2 ${t?"opacity-60":""}">
                ${be(Xi(e),s=>s.key,s=>"heading"in s?a`<p class="pt-1 text-xs font-semibold uppercase tracking-wider text-muted"
                              aria-hidden="true"
                              data-shipping-carrier>${s.heading}</p>`:a`
                          <shipping-method-row
                              class="block"
                              .method=${s.method}
                              .grouped=${s.grouped}
                              .disabled=${t}
                              .selected=${n?.carrier_code===s.method.carrier_code&&n.method_code===s.method.method_code}
                              @method-select=${this._onSelect}
                          ></shipping-method-row>
                      `)}
            </div>
        `}_onSelect(e){C().selectShippingMethod(e.detail)}}customElements.get("shipping-method-list")||customElements.define("shipping-method-list",Ji);function Qi(i){return a`<div class="rounded-control border border-subtle bg-surface p-3" data-shipping-address-replaced>
        <address-card .address=${i}></address-card>
    </div>`}function mt(){const i=h();return!i.isVirtual.get()&&(ks()!==null||Ve(i))}class Zi extends x(v){constructor(){super(...arguments),this._modeControl=!1,this._openPolicy=()=>{const e=this.querySelector("dialog[data-hyperion-shipping-policy]");e&&(typeof e.showModal=="function"?e.showModal():e.setAttribute("open",""))},this._closePolicy=()=>{const e=this.querySelector("dialog[data-hyperion-shipping-policy]");e&&(typeof e.close=="function"?e.close():e.removeAttribute("open"))}}createRenderRoot(){return this}connectedCallback(){if(super.connectedCallback(),this.classList.add("hc-host"),(E().hyperion?.shippingExtensions?.length??0)>0&&!h().isVirtual.get()){const e=()=>A(()=>import("./shipping-extension-host-CUAjsjl_.js"),__vite__mapDeps([8,1,2,9,6,7,10]),import.meta.url);e().catch(()=>new Promise(t=>setTimeout(t,1e3)).then(e)).catch(t=>{console.error("[hyperion-checkout] the shipping extensions could not be loaded",t),vs(),this.requestUpdate()})}mt()?A(()=>import("./delivery-mode-B0QjccQf.js"),__vite__mapDeps([11,1,2]),import.meta.url).then(()=>this.querySelector("delivery-mode")?.updateComplete).catch(e=>{console.error("[hyperion-checkout] the delivery mode control could not be loaded",e)}).finally(()=>this._releaseControlPlaceholder()):et("delivery-mode")}disconnectedCallback(){super.disconnectedCallback(),B.subtle.untrack(()=>Be.get())?.disconnected?.()}_releaseControlPlaceholder(){Se("delivery-mode")!==null&&(et("delivery-mode"),this.requestUpdate())}render(){const e=h();if(e.isVirtual.get())return null;const t=Be.get(),n=Ve(e),s=mt()||this._modeControl;this._modeControl=s;let r;if(t!==null)r=t.address(n?u:this._renderEditor());else if(n){const o=$s();r=o===null?u:xs(o.id)??u}else e.shippingAddressOverride.get()!==null&&tt(e)!==null?r=Qi(tt(e)):r=this._renderEditor();return a`
            <div>
                ${s?a`${Se("delivery-mode")??u}<delivery-mode class="contents"></delivery-mode>`:u}
                ${n?u:a`<h3 class="mb-4 text-base font-semibold text-brand">
                          ${l("Hyperion_Checkout::shipping_address_heading")}
                      </h3>`}
                ${r}
                <hc-section-status section="shipping-address"></hc-section-status>
                <hc-slot-outlet name="after-shipping-address"></hc-slot-outlet>
                <div class=${n?"":"mt-4 pt-2 border-t border-subtle"}>
                    ${n?a`<hc-section-status section="shipping-methods"></hc-section-status>`:a`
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
        `}_renderEditor(){const e=h();return e.customer.get()!==null?a`<address-selector mode="shipping"
                                      @saved-address-select=${this._onSavedPick}
                                      @address-change=${this._onAddressChange}
                                      @focusout=${this._onFormFocusOut}
                    ></address-selector>`:a`<address-form
                        mode="shipping"
                        .value=${e.shippingAddress.get()}
                        @address-change=${this._onAddressChange}
                        @focusout=${this._onFormFocusOut}
                    ></address-form>`}_renderShippingPolicy(){const e=E().shippingPolicy;if(!e||!e.isEnabled)return u;const t=Ri(e.shippingPolicyContent??"");return t.trim()===""?u:a`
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
                        <div class="text-sm text-brand space-y-2 max-h-[60vh] overflow-y-auto">${wi(t)}</div>
                        <div class="flex justify-end">
                            <hc-button variant="secondary"
                                       .label=${l("Hyperion_Checkout::shipping_policy_close")}
                                       @click=${this._closePolicy}></hc-button>
                        </div>
                    </div>
                </dialog>
            </div>
        `}_onAddressChange(e){const t=h(),n=t.shippingAddress.get()?.country_id??"";t.shippingAddress.set(e.detail),n!==""&&e.detail.country_id!==n?C().estimateShippingNow():C().scheduleShippingEstimate()}_onFormFocusOut(e){const t=e.currentTarget,n=e.relatedTarget;t!==null&&n instanceof Node&&t.contains(n)||C().flushShippingForm()}_onSavedPick(){C().estimateShippingNow()}}customElements.get("checkout-shipping")||customElements.define("checkout-shipping",Zi);ws(()=>A(()=>import("./payment-host-rkRJ1aNp.js").then(i=>i.m),__vite__mapDeps([12,1,2,9,6,7,5]),import.meta.url));let gt=()=>window.location.origin;function en(i){if(typeof i!="string"||i.trim()==="")return null;let e;try{e=new URL(i,`${gt()}/`)}catch{return null}if(e.protocol!=="https:"&&e.protocol!=="http:")return null;if(e.origin===gt())return e;const t=q()?.hyperion?.staticOrigins;return Array.isArray(t)&&t.includes(e.origin)?e:null}var tn=Object.defineProperty,Ye=(i,e,t,n)=>{for(var s=void 0,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&tn(e,t,s),s};const ft=new Set;function sn(i){if(!i)return null;const e=en(i);return e===null&&!ft.has(i)&&(ft.add(i),console.warn(`[hyperion-checkout] the logo ${i} of a payment method is not on an allowed origin`)),e&&e.href}class we extends x(v){constructor(){super(...arguments),this.row=null,this.unsupported=null,this.selected=!1,this._onRetryRow=()=>{const e=this.row;e!==null&&(U()?.retryRow(st(e.method.code,e.token)),this.requestUpdate())},this._onRetryEntry=()=>{const e=this.unsupported?.entry;e&&it().then(t=>t.retryEntry(e))}}createRenderRoot(){return this}render(){const e=U();if(this.unsupported!==null)return e===null?u:e.renderUnsupportedRow(this.unsupported,this._onRetryEntry);const t=this.row;if(t===null)return u;const n=t.method,s=t.token?`hc-pay-${t.token.key}`:`hc-pay-${n.code}`,r=t.token&&e!==null?e.tokenTitle(t):n.title,o=t.entry,d=o.methods?.[n.code],c=t.token!==null||o.type==="element",_=c?null:d?.description||o.description,m=c?null:sn(d?.logoUrl||o.logoUrl);return a`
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
                        aria-labelledby=${_?`${s}-title`:u}
                        aria-describedby=${_?`${s}-description`:u}
                        @change=${this._onSelect}
                    />
                    <span class=${_||m?"min-w-0 flex-1 break-words text-sm":"text-sm"}>
                        <span id=${_?`${s}-title`:u} class="font-medium text-brand">${r}</span>
                        ${_?a`<span id="${s}-description" class="block text-secondary">${_}</span>`:u}
                    </span>
                    ${m?a`<img src=${m} alt="" width="40" height="24" class="-my-0.5 h-6 w-10 shrink-0 object-contain">`:u}
                </label>
                ${this.selected&&e!==null?e.renderRowBody(t,this._onRetryRow):u}
            </div>
        `}updated(){if(!this.isConnected)return;const e=this.row;if(!this.selected||e===null||this.unsupported!==null)return;const t=U();if(t===null){it().then(()=>this.requestUpdate(),o=>{console.error("[hyperion-checkout] the payment host could not be loaded",o)});return}const n=this.querySelector("[data-payment-body]");if(n===null)return;const s=st(e.method.code,e.token),r=t.elementFor({rowKey:s,entry:e.entry,method:{code:e.method.code,title:e.method.title},token:e.token});if(r===null){Cs(e.entry);return}t.attach(n,s,r)}_onSelect(){const e=this.row;e!==null&&this.dispatchEvent(new CustomEvent("payment-select",{detail:{code:e.method.code,...e.token?{publicHash:e.token.publicHash}:{}},bubbles:!0,composed:!0}))}}Ye([p({attribute:!1})],we.prototype,"row");Ye([p({attribute:!1})],we.prototype,"unsupported");Ye([p({type:Boolean})],we.prototype,"selected");customElements.get("payment-method-row")||customElements.define("payment-method-row",we);class nn extends x(v){constructor(){super(...arguments),this._last=null,this._announcement=""}createRenderRoot(){return this}render(){const e=h(),t=Ss(e.availablePaymentMethods.get(),e.totals.get()),n=e.selectedPaymentMethod.get(),s=t.map(r=>r.code).join(",");return this._last!==null&&this._last.codes!==s&&this._last.selected!==null&&n===null?this._announcement=l("Hyperion_Checkout::payment_methods_updated"):this._last!==null&&this._last.codes!==s&&(this._announcement=""),this._last={codes:s,selected:n},a`
            <p class="sr-only" role="status" aria-live="polite" data-payment-methods-status>${this._announcement}</p>
            ${this._renderList(t)}
        `}_renderList(e){const t=h();As(e);const n=Es(e),s=U();if(s!==null)for(const d of n)s.checkUsable(d.entry,d.method.code);const r=t.selectedPaymentMethod.get(),o=s!==null&&s.showsUnsupportedPayments()?s.unsupportedRows(t.availablePaymentMethods.get()):[];if(n.length===0&&o.length===0){if(t.quoteWritesPending.get()>0||t.isSettlingTotals.get()||t.isLoadingShippingMethods.get()||t.estimateState.get()==="loading")return a`
                    <div class="space-y-2"
                         aria-busy="true"
                         aria-label=${l("Hyperion_Checkout::payment_method_aria")}
                         data-payment-methods-loading>
                        <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse" aria-hidden="true"></div>
                        <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse" aria-hidden="true"></div>
                    </div>
                `;if(e.length===0&&!t.isVirtual.get()&&t.appliedShippingMethod.get()===null){const c=Et(t);return a`<p class="text-sm text-muted" data-payment-methods-waiting>
                    ${c?l("Hyperion_Checkout::shipping_none_available"):l("Hyperion_Checkout::payment_waiting_for_shipping")}
                </p>`}return s?.reportHidden(e.filter(c=>Ps(c.code)!==null).map(c=>c.code)),a`<p class="text-sm text-danger" role="alert" data-payment-methods-none>
                ${l("Hyperion_Checkout::payment_none_available")}
            </p>`}return a`
            <div role="radiogroup"
                 aria-label=${l("Hyperion_Checkout::payment_method_aria")}
                 class="space-y-2">
                ${be(n,d=>d.token?.publicHash??d.method.code,d=>a`
                    <payment-method-row
                        class="block"
                        .row=${d}
                        .selected=${r===d.method.code&&(d.token===null||Hs(d.method.code)?.publicHash===d.token.publicHash)}
                        @payment-select=${this._onSelect}
                    ></payment-method-row>
                `)}
                ${o.length>0?be(o,d=>`unsupported:${d.method.code}`,d=>a`
                        <payment-method-row class="block" .unsupported=${d}></payment-method-row>
                    `):u}
            </div>
        `}_onSelect(e){const t=h();if(Fs(e.detail.code),e.detail.publicHash){Rs(e.detail.code,e.detail.publicHash),t.selectedPaymentMethod.set(e.detail.code);return}t.selectedPaymentMethod.set(e.detail.code),C().savePaymentMethod()}}customElements.get("payment-method-list")||customElements.define("payment-method-list",nn);class rn extends x(v){createRenderRoot(){return this}render(){const e=h(),t=e.isVirtual.get(),n=Os(e),s=Ve(e),r=s||e.shippingAddressOverride.get()?.separateBilling===!0,o=e.billingAddress.get(),c=e.customer.get()!==null?a`<address-selector mode="billing"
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
                          ${r?u:a`<hc-checkbox
                                    name="billing_same_as_shipping"
                                    label=${l("Hyperion_Checkout::billing_same_as_shipping")}
                                    .checked=${n}
                                    @value-change=${this._onToggle}
                                ></hc-checkbox>`}
                          ${n?u:a`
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
        `}_onToggle(e){h().billingSameAsShipping.set(e.detail.checked),C().invalidateBillingSync(),C().syncBillingAddress()}_onBillingChange(e){h().billingAddress.set(e.detail),C().invalidateBillingSync(),C().scheduleBillingSync()}_onSavedBillingPick(){C().invalidateBillingSync(),C().syncBillingAddress()}}customElements.get("checkout-payment")||customElements.define("checkout-payment",rn);function bt(i,e,t,n,s){return e==="both"?[{code:`${i.code}_excl`,label:s.exclTax(i.title),value:t,kind:"regular"},{code:`${i.code}_incl`,label:s.inclTax(i.title),value:n,kind:"regular"}]:[{code:i.code,label:i.title,value:e==="including"?n:t,kind:"regular"}]}function yt(i,e){const t={code:"shipping",label:i,value:0,kind:"regular"};return e.shippingNotCalculated!==void 0&&(t.text=e.shippingNotCalculated),t}function on(i,e){const t=i.title??"";if(i.percent==null||!Number.isFinite(Number(i.percent)))return t;const n=e.percent?e.percent(Number(i.percent)):`${Number(i.percent)}%`;return t===""?n:`${t} (${n})`}function an(i,e,t){const n=Number(i.value);if(n===0&&!e.isZeroTaxDisplayed)return[];const s=[];if(e.isFullTaxSummaryDisplayed){const o=i.extension_attributes?.tax_grandtotal_details??[];for(const d of o)s.push({code:"tax_rate",label:(d.rates??[]).map(c=>on(c,t)).filter(c=>c!=="").join(", "),value:Number(d.amount??0),kind:"detail"})}return s.push({code:i.code,label:i.title,value:n,kind:"regular"}),s}const vt="grand_total",ln=["tax_subtotal","tax_shipping","weee","msrp"];function $t(i,e){if(i==null||Array.isArray(i)||!Object.hasOwn(i,e))return;const t=i[e];if(typeof t!="number"&&(typeof t!="string"||t.trim()===""))return;const n=Number(t);return Number.isFinite(n)?n:void 0}function cn(i,e){const t=$t(e,vt),n=t===void 0?Number.MAX_VALUE:t-.5;let s=-Number.MAX_VALUE;const r=i.map((o,d)=>{const c=$t(e,o.code);let _;return c!==void 0?(_=c,ln.includes(o.code)||(s=c)):_=o.code===vt?1/0:Math.min(s,n),{segment:o,position:_,index:d}});return r.sort((o,d)=>o.position===d.position?o.index-d.index:o.position<d.position?-1:1),r.map(o=>o.segment)}function xt(i,e,t,n={}){const s=[],r=n.shippingPending===!0,o=cn(i.total_segments,n.totalsSort),d=o.some(c=>c.code==="shipping");for(const c of o)switch(c.code){case"subtotal":s.push(...bt(c,e.reviewTotalsDisplayMode,Number(i.subtotal),Number(i.subtotal_incl_tax),t)),r&&!d&&s.push(yt(t.shippingTitle??"",t));break;case"shipping":r?s.push(yt(c.title||(t.shippingTitle??""),t)):c.value!==null&&c.value!==void 0&&s.push(...bt(c,e.reviewShippingDisplayMode,Number(i.shipping_amount),Number(i.shipping_incl_tax),t));break;case"tax":s.push(...an(c,e,t));break;case"grand_total":{const _=Number(c.value),m={code:c.code,label:c.title,value:_,kind:"grand"};r&&(m.provisional=!0),e.includeTaxInGrandTotal&&(s.push({code:"grand_total_excl",label:t.exclTax(c.title),value:_-Number(i.tax_amount),kind:"regular"}),m.label=t.inclTax(c.title)),s.push(m);break}default:{if(c.value===null||c.value===void 0)break;const _=Number(c.value);if(!Number.isFinite(_)||_===0)break;const m={code:c.code,label:c.title,value:_,kind:"regular"};_<0&&(m.tone="discount"),s.push(m)}}return s}function dn(i,e,t){return i==="excluding"?e:t}function Wt(i){return!i.isVirtual.get()&&i.appliedShippingMethod.get()===null&&i.optimisticTotals.get()===null}function Ke(i=h()){const e=i.totals.get(),t=i.optimisticTotals.get(),n=t??e;if(!n)return null;const s=n.total_segments.find(o=>o.code==="grand_total"),r=s?.value??n.grand_total;return{label:s?.title??"",text:I(r,j()),settled:t===null&&!i.isSettlingTotals.get()&&!Wt(i)}}function un(i){try{return new Intl.NumberFormat(Is(),{style:"percent",maximumFractionDigits:4}).format(i/100)}catch{return`${i}%`}}function hn(){return{exclTax:i=>l("Hyperion_Checkout::total_excl_tax",{title:i}),inclTax:i=>l("Hyperion_Checkout::total_incl_tax",{title:i}),shippingNotCalculated:l("Hyperion_Checkout::shipping_not_calculated"),shippingTitle:l("Hyperion_Checkout::shipping_heading"),percent:un}}const pn={grand:"mt-auto flex items-center justify-between gap-3 pt-2 border-t border-subtle text-base font-bold text-heading",detail:"flex items-center justify-between gap-3 text-xs text-muted",regular:"flex items-center justify-between gap-3 text-sm text-brand"};function _n(i){const e=new Map;return i.map(t=>{const n=e.get(t.code)??0;e.set(t.code,n+1);const s=t.text===void 0?t.code:`${t.code}:text`;return{key:n===0?s:`${s}:${n}`,row:t}})}class mn extends x(v){constructor(){super(...arguments),this._seenGrand=null,this._announcement=""}createRenderRoot(){return this}render(){const e=h(),t=e.totals.get(),n=e.optimisticTotals.get()??t;if(!n)return null;const s=e.isSettlingTotals.get(),r=e.isVirtual.get(),o=E(),d=j(),c=hn(),_={shippingPending:Wt(e),totalsSort:o.hyperion?.totalsSort},m=xt(n,o,c,_),b=t===null||t===n?m:xt(t,o,c,_),f=t===null?void 0:b.find(g=>g.kind==="grand");this._trackAnnouncement(f?`${f.label} ${I(f.value,d)}`:null,e.optimisticTotals.get()===null&&!s);const y=this._baseChargeNotice(n.base_currency_code,n.quote_currency_code,n.base_grand_total);return a`
            <dl class="flex flex-col gap-1.5 ${r?"min-h-[5.3125rem]":"min-h-[6.9375rem]"}"
                data-hyperion-totals>
                ${be(_n(m),g=>g.key,({row:g})=>{const w=g.kind==="grand"&&(s||g.provisional===!0);return a`
                        <div class="${pn[g.kind]} ${g.tone==="discount"?"text-success":""}"
                             data-total=${g.code}
                             ?data-provisional=${w}
                             aria-busy=${g.kind==="grand"&&s?"true":u}>
                            <dt class="min-w-0 flex-1 truncate" title=${g.label}>${g.label}</dt>
                            <dd class="shrink-0 whitespace-nowrap text-right ${g.text!==void 0?"text-muted":""}">
                                ${g.text??I(g.value,d)}
                            </dd>
                        </div>
                        ${g.code==="shipping"?this._shippingSummaries(e):u}
                    `})}
            </dl>
            ${y!==null?a`<p class="mt-1 text-xs text-muted text-right" data-base-charge-notice>${y}</p>`:u}
            <div role="status"
                 aria-live="polite"
                 class="sr-only"
                 data-hyperion-grand-total-live>${this._announcement}</div>
        `}_shippingSummaries(e){const t=Be.get();return t!==null?t.summary():e.isVirtual.get()?u:Ts(e.selectedShippingMethod.get())}_trackAnnouncement(e,t){if(!(e===null||e===this._seenGrand)){if(this._seenGrand===null){this._seenGrand=e;return}t&&(this._announcement=l("Hyperion_Checkout::summary_updated",{total:e}),this._seenGrand=e)}}_baseChargeNotice(e,t,n){if(typeof e!="string"||typeof t!="string"||e===""||t===""||e===t)return null;const s=E().basePriceFormat??j();return l("Hyperion_Checkout::base_charge_notice",{amount:I(n,s)})}}customElements.get("summary-totals")||customElements.define("summary-totals",mn);function gn(i,e=!1){const t=i.weee_tax_applied;if(t==null||t==="")return[];let n;try{n=typeof t=="string"?JSON.parse(t):t}catch{return[]}if(!Array.isArray(n))return[];const s=[];for(const r of n){if(!r||typeof r!="object")continue;const o=r,d=Number(e?o.amount_incl_tax??o.amount:o.amount),c=Number(e?o.row_amount_incl_tax??o.row_amount:o.row_amount);!Number.isFinite(c)||c<=0||s.push({title:typeof o.title=="string"&&o.title!==""?o.title:l("Hyperion_Checkout::fpt_fallback_title"),amount:Number.isFinite(d)?d:0,rowAmount:c})}return s}var fn=Object.defineProperty,Gt=(i,e,t,n)=>{for(var s=void 0,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&fn(e,t,s),s};class Xe extends v{constructor(){super(...arguments),this.eager=!1}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.hasAttribute("role")||this.setAttribute("role","listitem")}render(){const e=this.item,t=E(),n=this._imageFromConfig(t,String(e.item_id))??e.thumbnail??"",s=this._parseOptions(e.options),r=t.isWeeeEnabled?gn(e,t.reviewItemPriceDisplayMode==="including"):[],o=t.hyperion.itemMessages?.[String(e.item_id)],d=Array.isArray(o)?o.filter(c=>typeof c=="string"&&c!==""):[];return a`
            <div class="flex gap-3 py-2">
                ${n?a`<img src=${n}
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
                    ${r.length>0?a`<ul class="text-xs text-muted mt-0.5" data-hyperion-fpt>
                                ${r.map(c=>a`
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
        `}_rowTotal(e,t){const n=Number(e.row_total),s=Number(e.row_total_incl_tax??e.row_total);return dn(t.reviewItemPriceDisplayMode,n,s)}_parseOptions(e){if(!e)return[];let t;if(typeof e=="string")try{const n=JSON.parse(e);t=Array.isArray(n)?n:[]}catch{return[]}else t=e;return t.map(n=>({label:String(n.label??""),value:Fi(String(n.value??""))}))}_imageFromConfig(e,t){const s=e.imageData;if(!s||typeof s!="object")return null;const r=s[t];if(!r||typeof r!="object")return null;const o=r.src;return typeof o=="string"?o:null}}Gt([p({type:Object})],Xe.prototype,"item");Gt([p({type:Boolean})],Xe.prototype,"eager");customElements.get("summary-item")||customElements.define("summary-item",Xe);var bn=Object.defineProperty,yn=Object.getOwnPropertyDescriptor,zt=i=>{throw TypeError(i)},Yt=(i,e,t,n)=>{for(var s=yn(e,t),r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&bn(e,t,s),s},Kt=(i,e,t)=>e.has(i)||zt("Cannot "+t),kt=(i,e,t)=>(Kt(i,e,"read from private field"),t?t.call(i):e.get(i)),wt=(i,e,t)=>e.has(i)?zt("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(i):e.set(i,t),Ct=(i,e,t,n)=>(Kt(i,e,"write to private field"),e.set(i,t),t),_e,me;const X="sales_rule_coupon_request";class Je extends x(v){constructor(){super(...arguments),wt(this,_e,!1),wt(this,me,!1),this._appliedId=`${ye()}-coupon-applied`,this._onCodeInput=e=>{N.set(e.detail.value);const t=h();t.couponError.get()!==null&&t.couponError.set(null)},this._cancel=()=>{this._open=!1,N.set(""),h().couponError.set(null)},this._onSubmit=e=>{e.preventDefault(),N.get().trim()!==""&&this._apply()},this._apply=async()=>{if(this._busy)return;const e=h();if(qs(e,X)&&Bs(e,X)===""){De(X,l("Hyperion_Checkout::validation_required")),Ms(X);return}this._busy=!0;let t;try{t=await C().applyCoupon(N.get().trim()),t&&(N.set(""),this._open=!1)}finally{this._busy=!1}t&&await this._keepFocus("[data-coupon-remove] button")},this._remove=async()=>{this._busy=!0;try{await C().removeCoupon()}finally{this._busy=!1}await this._keepFocus('input[name="coupon_code"], [data-coupon-toggle]')}}get _open(){return kt(this,_e)}set _open(e){Ct(this,_e,e)}get _busy(){return kt(this,me)}set _busy(e){Ct(this,me,e)}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),N.get().trim()!==""&&(this._open=!0)}render(){const e=h(),t=N.get(),n=e.appliedCoupon.get(),s=ge(X)===null?e.couponError.get():null;return n?a`
                <div class="rounded-md border border-accent/30 bg-accent/5 p-3">
                    <div class="flex items-center justify-between gap-3">
                        <div id=${this._appliedId}>
                            <p class="text-sm font-medium text-brand">
                                ${l("Hyperion_Checkout::coupon_applied")}
                            </p>
                            <p class="text-xs text-brand">
                                <code>${n}</code>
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
                        class="flex min-h-6 items-center text-sm font-medium text-accent hover:underline"
                        data-coupon-toggle
                        @click=${()=>{this._open=!0}}>
                    ${l("Hyperion_Checkout::coupon_have_code")}
                </button>
            `}async _keepFocus(e){await this.updateComplete;const t=document.activeElement;if(t!==null&&t!==document.body&&t.isConnected)return;this.querySelector(e)===null&&await Promise.all(Array.from(this.querySelectorAll("hc-button, hc-text-input")).map(s=>s.updateComplete)),this.querySelector(e)?.focus({preventScroll:!0})}}_e=new WeakMap;me=new WeakMap;Yt([P()],Je.prototype,"_open");Yt([P()],Je.prototype,"_busy");customElements.get("coupon-form")||customElements.define("coupon-form",Je);var vn=Object.defineProperty,$n=(i,e,t,n)=>{for(var s=void 0,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&vn(e,t,s),s};const xn=3;class Xt extends x(v){constructor(){super(...arguments),this.collapsible=!1}createRenderRoot(){return this}render(){return this.collapsible?this._renderCollapsible():a`
            <div class="rounded-card border border-subtle bg-surface-raised">
                ${this._renderContent()}
            </div>
        `}_renderCollapsible(){const e=h(),t=e.items.get().reduce((s,r)=>s+(Number(r.qty)||0),0),n=Ke(e);return a`
            <details class="group rounded-card border border-subtle bg-surface-raised">
                <summary class="flex h-[3.375rem] cursor-pointer list-none items-center justify-between gap-3 rounded-card px-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden"
                         data-hyperion-summary-bar>
                    <span class="flex min-w-0 items-center gap-2 text-sm font-medium text-brand">
                        <svg class="h-4 w-4 shrink-0 group-open:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                        </svg>
                        <span class="truncate">${Ns("Hyperion_Checkout::summary_items",t)}</span>
                    </span>
                    <span class="shrink-0 text-base font-bold text-heading" data-hyperion-summary-bar-total>
                        ${n?.text??u}
                    </span>
                </summary>
                <div class="border-t border-subtle">
                    ${this._renderContent()}
                </div>
            </details>
        `}_renderContent(){const e=h().items.get(),t=E(),n=t.hyperion?.cartUrl||t.cartUrl;return a`
            <section aria-labelledby="hc-summary-heading" class="p-4 space-y-3">
                <div class="flex items-baseline justify-between gap-3">
                    <h2 id="hc-summary-heading" class="text-lg font-bold text-heading tracking-tight">
                        ${l("Hyperion_Checkout::summary_heading")}
                    </h2>
                    ${n?a`<a href=${n}
                                  class="shrink-0 text-sm font-medium text-accent hover:underline"
                                  data-hyperion-edit-cart>${l("Hyperion_Checkout::summary_edit_cart")}</a>`:u}
                </div>
                <div role="list" class="divide-y divide-subtle">
                    ${e.map((s,r)=>a`
                        <summary-item class="block" .item=${s} .eager=${r<xn}></summary-item>
                    `)}
                </div>
                <div class="border-t border-subtle pt-3">
                    <summary-totals></summary-totals>
                    <hc-slot-outlet name="summary-after-totals"></hc-slot-outlet>
                </div>
                <coupon-form class="block"></coupon-form>
                <hc-section-status section="coupon"></hc-section-status>
            </section>
        `}}$n([p({type:Boolean,reflect:!0})],Xt.prototype,"collapsible");customElements.get("order-summary")||customElements.define("order-summary",Xt);var kn=Object.defineProperty,Jt=(i,e,t,n)=>{for(var s=void 0,r=i.length-1,o;r>=0;r--)(o=i[r])&&(s=o(e,t,s)||s);return s&&kn(e,t,s),s};function wn(i){if(i===null)return!1;const e=Gs(i);return(e===null?null:zs(e).ownsPlaceOrder)??Ys(i)?.ownsPlaceOrder===!0}class Qe extends x(v){constructor(){super(...arguments),this._selectors=Ls(),this._hint=null,this._invalid=[],this._onClick=async()=>{if(h().orderOutcome.get()!=="none")return;const e=await Us();e.status==="blocked"&&await this._revealMissing(e.reason),await this._takeLostFocus()}}createRenderRoot(){return this}willUpdate(){if(this._hint===null)return;const e=h();e.orderOutcome.get()!=="none"||e.sessionExpired.get()||e.quoteGone.get()||this._selectors.canPlaceOrder.get()?(this._hint=null,this._invalid=[]):this._hint===Ds()&&(this._hint=Vs(e,this._selectors))}render(){const e=h(),t=U(),n=e.orderOutcome.get()==="placed"&&t!==null,s=t?.renderOrderPlaced(js(E().defaultSuccessPageUrl??""),n,e.orderContinuation.get())??u;return a`${n?u:this._renderButton()}${s}`}_renderButton(){const e=h(),t=U();if(wn(e.selectedPaymentMethod.get()))return u;const n=this._selectors.canPlaceOrder.get(),s=e.isPlacingOrder.get()||e.orderOutcome.get()==="placing",r=Ke(e);let o=l("Hyperion_Checkout::place_order");return s?o=l("Hyperion_Checkout::placing_order"):r!==null&&r.settled&&(o=l("Hyperion_Checkout::place_order_amount",{total:r.text})),a`
            <hc-button variant="primary"
                       class="block"
                       data-hyperion-place-order
                       .label=${o}
                       .softDisabled=${!n}
                       .loading=${s}
                       @click=${this._onClick}></hc-button>
            ${this._hint!==null?a`<p class="mt-2 text-sm text-danger"
                          role="status"
                          tabindex="-1"
                          data-place-order-hint>${this._hint}</p>`:u}
            ${this._hint!==null&&t!==null?t.renderErrorSummary(this._invalid):u}
        `}async _takeLostFocus(){await this.updateComplete,!(document.activeElement!==null&&document.activeElement!==document.body)&&this.querySelector("[data-hyperion-place-order] button")?.focus({preventScroll:!0})}async _revealMissing(e){if(e==="busy"||e==="write-failed"||e==="outcome-unknown")return;const t=h();if(!this._selectors.emailValid.get()){const _=ne(t.email.get());_&&t.fieldErrors.set({...t.fieldErrors.get(),email:l(_)})}const n=document.activeElement;if(Ti(),this._hint=Ws(t,e),e==="updating")return;await this.updateComplete,await new Promise(_=>setTimeout(_,0));const s=this.closest("checkout-app")??document,r=Array.from(s.querySelectorAll('[aria-invalid="true"]'));this._invalid=U()?.invalidFieldsOf(r)??[];const o=document.activeElement,d=o!==null&&o!==n&&o!==document.body;(s.querySelector(d?'[aria-invalid="true"],:focus':'[aria-invalid="true"]')??this.querySelector("[data-place-order-hint]"))?.focus()}}Jt([P()],Qe.prototype,"_hint");Jt([P()],Qe.prototype,"_invalid");customElements.get("place-order-button")||customElements.define("place-order-button",Qe);const Cn=96;class Sn extends x(v){constructor(){super(...arguments),this._shown=null}createRenderRoot(){return this}updated(){const e=h().globalError.get();e!==this._shown&&(this._shown=e,e!==null&&this._reveal())}_reveal(){const e=this.querySelector("[data-error-banner]");if(!e||typeof e.scrollIntoView!="function")return;const t=e.getBoundingClientRect();if(t.top>=Cn&&t.bottom<=window.innerHeight)return;const n=typeof window.matchMedia=="function"&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;e.scrollIntoView({block:"center",behavior:n?"auto":"smooth"})}render(){const e=h(),t=e.globalError.get(),n=e.minimumOrderError.get();return!t&&!n?u:a`
            <div role="alert"
                 data-error-banner
                 class="rounded-md border border-danger/40 bg-danger/5 p-3 flex items-start gap-3">
                <p class="flex-1 text-sm text-error-strong">${t??n??""}</p>
                ${t?a`<button type="button"
                                   class="-m-1 p-1 text-xs text-error-strong hover:underline"
                                   @click=${()=>e.globalError.set(null)}>
                              ${l("Hyperion_Checkout::dismiss")}
                          </button>`:u}
            </div>
        `}}customElements.get("error-banner")||customElements.define("error-banner",Sn);function An(){const i=q()?.hyperion;if(i?.loginUrl)return i.loginUrl;const e=i?.baseUrl??"/";return`${e.endsWith("/")?e:`${e}/`}customer/account/login/`}let En=()=>A(()=>import("./loading-overlay-Dk3NQdrY.js"),__vite__mapDeps([13,1,2]),import.meta.url),Oe=null;function Te(){return Oe??=En().catch(i=>{throw Oe=null,console.error("[hyperion-checkout] the order overlay could not be loaded",i),i}),Oe}function Pn(){Te().catch(Te).catch(()=>{});let i;try{i=h()}catch{return}Ks(()=>i.sessionExpired.get()||i.isPlacingOrder.get(),e=>{!e||customElements.get("hc-session-expired")||Te().catch(()=>{i.sessionExpired.get()&&Xs(An())})})}function Hn(i){const e=[];(i.isOrderLevelGiftOptionsEnabled===!0||i.isItemLevelGiftOptionsEnabled===!0)&&e.push(A(()=>import("./checkout-gift-message-CHPGquB7.js"),__vite__mapDeps([14,1,2]),import.meta.url));const t=i.checkoutAgreements;return t?.isEnabled&&(t.agreements?.length??0)>0&&e.push(A(()=>import("./checkout-agreements-SRZQbzC-.js"),__vite__mapDeps([15,1,2]),import.meta.url)),Object.values(i.hyperion?.captcha?.forms??{}).some(s=>s?.isRequired===!0)&&e.push(A(()=>import("./captcha-field-CJJhumVt.js"),__vite__mapDeps([0,1,2]),import.meta.url)),Js()&&e.push(A(()=>import("./hyperion-recaptcha-DPWX8kCx.js"),__vite__mapDeps([16,1,2,7]),import.meta.url)),(i.hyperion?.addressFields?.length??0)>0&&e.push(A(()=>import("./address-fields-BdHh43Ed.js"),__vite__mapDeps([17,1,2]),import.meta.url)),e.push(Qs()),Pn(),Promise.all(e)}const Fn=()=>A(()=>import("./runtime-DMPaXCk0.js"),__vite__mapDeps([18,1,2,9,6,7,10,4]),import.meta.url),Rn="(min-width: 1024px)",Ie="rounded-card border border-subtle bg-surface p-4 space-y-3",qe="text-lg font-bold text-heading tracking-tight";class Qt extends x(v){constructor(){super(...arguments),this._wideLayout=null,this._onLayoutChange=()=>{this.requestUpdate()},this._onLoginRequest=async e=>{const t=e.detail,{inlineLogin:n}=await A(async()=>{const{inlineLogin:s}=await import("./login-action-BArSRPN_.js");return{inlineLogin:s}},__vite__mapDeps([19,1,2]),import.meta.url);await n(void 0,typeof t?.rememberMe=="boolean"?{rememberMe:t.rememberMe}:{})}}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),typeof window.matchMedia=="function"&&(this._wideLayout=window.matchMedia(Rn),this._wideLayout.addEventListener("change",this._onLayoutChange))}disconnectedCallback(){this._wideLayout?.removeEventListener("change",this._onLayoutChange),this._wideLayout=null,super.disconnectedCallback()}render(){const e=h(),t=e.isVirtual.get(),n=e.customer.get()!==null,s=this._wideLayout?.matches??!1,r=Ke(e);return a`
            <div class="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 p-4">
                ${s?u:a`<order-summary class="block min-w-0" collapsible></order-summary>`}
                <div class="space-y-6 min-w-0" data-hyperion-checkout-sections>
                    <h1 class="text-3xl font-bold text-heading tracking-tight">
                        ${l("Hyperion_Checkout::checkout_heading")}
                    </h1>
                    <error-banner></error-banner>
                    <section aria-labelledby="hc-email-heading" class=${Ie}>
                        <h2 id="hc-email-heading" class=${qe}>
                            ${n?l("Hyperion_Checkout::signed_in_as"):l("Hyperion_Checkout::contact_heading")}
                        </h2>
                        ${n?a`<p class="text-sm text-muted">${e.email.get()}</p>`:a`<checkout-email class="block" @login-request=${this._onLoginRequest}></checkout-email>`}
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
                                          <span>${r?.label??u}</span>
                                          <span>${r?.text??u}</span>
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
        `}}customElements.get("checkout-app")||customElements.define("checkout-app",Qt);const In=Object.freeze(Object.defineProperty({__proto__:null,CheckoutApp:Qt,loadExtensionRuntime:Fn,loadOptionalSections:Hn},Symbol.toStringTag,{value:"Module"}));export{P as a,je as b,be as c,W as d,x as e,I as f,Ti as g,en as h,We as i,wi as j,Fi as k,An as l,In as m,p as n,R as o,Qi as r,Ri as s,Pt as t,G as v};
//# sourceMappingURL=checkout-app-CobJcZIi.js.map
