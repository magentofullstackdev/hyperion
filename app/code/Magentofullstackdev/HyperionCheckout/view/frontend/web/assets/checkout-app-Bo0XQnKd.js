const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./captcha-field-CDe-lNMR.js","./checkout-6WwHqrOJ.js","./checkout-BZQxzMJD.css","./slot-binding-CSymjklq.js","./slots-Cx41gEYz.js","./slot-render-CdZiVZJ_.js","./context-BgqHPwaV.js","./load-script-DNHf_Ah2.js","./shipping-extension-host-CYpfxlpf.js","./call-Bxf5xkS1.js","./request-filters-CsILulS0.js","./delivery-mode-D9vp_wv5.js","./payment-host-x-pqlGrn.js","./loading-overlay-BwiB5fuX.js","./checkout-gift-message-YLehdK8a.js","./checkout-agreements-CTisWOF_.js","./hyperion-recaptcha-SvKhQSiw.js","./address-fields-Cz03ELTG.js","./runtime-CDmFjzkP.js","./login-action-CI9I48A0.js"])))=>i.map(i=>d[i]);
import{S as I,j as Yt,f as Kt,u as Xt,i as v,g as p,A as u,b as a,d as Jt,t as l,p as L,s as Qt,a as Be,c as Zt,e as ce,r as es,h as ts,k as ss,_ as A,o as is,m as ns,l as rs,n as Z,q as os,v as as,E as vt,w as E,x as ls,y as cs,z as ds,B as Xe,C as us,D as hs,F as $t,G as ps,H as _s,I as be,J as ms,K as V,L as xt,M as C,N as gs,O as Je,P as Re,Q as ye,R as Le,T as fs,U as bs,V as Qe,W as ys,X as vs,Y as U,Z as Ze,$ as et,a0 as $s,a1 as xs,a2 as ks,a3 as ws,a4 as Cs,a5 as Ss,a6 as As,a7 as Es,a8 as Ps,a9 as Hs,aa as Fs,ab as N,ac as Ts,ad as Rs,ae as Os,af as Is,ag as qs,ah as Ns,ai as Bs,aj as Ls,ak as Ms,al as Ds,am as Us,an as Vs,ao as js,ap as Ws,aq as Gs,ar as zs,as as Ys}from"./checkout-6WwHqrOJ.js";/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const Ks=Symbol("SignalWatcherBrand"),Xs=new FinalizationRegistry((({watcher:s,signal:e})=>{s.unwatch(e)})),tt=new WeakMap;function x(s){return s[Ks]===!0?(console.warn("SignalWatcher should not be applied to the same class more than once."),s):class extends s{constructor(){super(...arguments),this._$St=new I.State(0),this._$Si=!1,this._$So=!0,this._$Sh=new Set}_$Sl(){if(this._$Su!==void 0)return;this._$Sv=new I.Computed((()=>{this._$St.get(),super.performUpdate()}));const e=this._$Su=new I.subtle.Watcher((function(){const t=tt.get(this);t!==void 0&&(t._$Si===!1&&t.requestUpdate(),this.watch())}));tt.set(e,this),Xs.register(this,{watcher:e,signal:this._$Sv}),e.watch(this._$Sv)}_$Sp(){this._$Su!==void 0&&(this._$Su.unwatch(this._$Sv),this._$Sv=void 0,this._$Su=void 0)}performUpdate(){this.isUpdatePending&&(this._$Sl(),this._$Si=!0,this._$St.set(this._$St.get()+1),this._$Si=!1,this._$Sv.get())}update(e){try{this._$So?(this._$So=!1,super.update(e)):this._$Sh.forEach((t=>t.commit()))}finally{this.isUpdatePending=!1,this._$Sh.clear()}}requestUpdate(e,t,n){this._$So=!0,super.requestUpdate(e,t,n)}connectedCallback(){super.connectedCallback(),this.requestUpdate()}disconnectedCallback(){super.disconnectedCallback(),queueMicrotask((()=>{this.isConnected===!1&&this._$Sp()}))}_(e){this._$Sh.add(e);const t=this._$So;this.requestUpdate(),this._$So=t}m(e){this._$Sh.delete(e)}}}/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const kt={ATTRIBUTE:1,CHILD:2},Me=s=>(...e)=>({_$litDirective$:s,values:e});let De=class{constructor(e){}get _$AU(){return this._$AM._$AU}_$AT(e,t,n){this._$Ct=e,this._$AM=t,this._$Ci=n}_$AS(e,t){return this.update(e,t)}update(e,t){return this.render(...t)}};/**
 * @license
 * Copyright 2020 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const{I:Js}=Yt,st=s=>s,it=()=>document.createComment(""),G=(s,e,t)=>{const n=s._$AA.parentNode,i=e===void 0?s._$AB:e._$AA;if(t===void 0){const r=n.insertBefore(it(),i),o=n.insertBefore(it(),i);t=new Js(r,o,s,s.options)}else{const r=t._$AB.nextSibling,o=t._$AM,d=o!==s;if(d){let c;t._$AQ?.(s),t._$AM=s,t._$AP!==void 0&&(c=s._$AU)!==o._$AU&&t._$AP(c)}if(r!==i||d){let c=t._$AA;for(;c!==r;){const _=st(c).nextSibling;st(n).insertBefore(c,i),c=_}}}return t},B=(s,e,t=s)=>(s._$AI(e,t),s),Qs={},wt=(s,e=Qs)=>s._$AH=e,Zs=s=>s._$AH,ve=s=>{s._$AR(),s._$AA.remove()};/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */I.State;I.Computed;/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const ei={attribute:!0,type:String,converter:Xt,reflect:!1,hasChanged:Kt},ti=(s=ei,e,t)=>{const{kind:n,metadata:i}=t;let r=globalThis.litPropertyMetadata.get(i);if(r===void 0&&globalThis.litPropertyMetadata.set(i,r=new Map),n==="setter"&&((s=Object.create(s)).wrapped=!0),r.set(t.name,s),n==="accessor"){const{name:o}=t;return{set(d){const c=e.get.call(this);e.set.call(this,d),this.requestUpdate(o,c,s,!0,d)},init(d){return d!==void 0&&this.C(o,void 0,s,d),d}}}if(n==="setter"){const{name:o}=t;return function(d){const c=this[o];e.call(this,d),this.requestUpdate(o,c,s,!0,d)}}throw Error("Unsupported decorator location: "+n)};function h(s){return(e,t)=>typeof t=="object"?ti(s,e,t):((n,i,r)=>{const o=i.hasOwnProperty(r);return i.constructor.createProperty(r,n),o?Object.getOwnPropertyDescriptor(i,r):void 0})(s,e,t)}/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */function P(s){return h({...s,state:!0,attribute:!1})}var si=Object.defineProperty,ii=(s,e,t,n)=>{for(var i=void 0,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&si(e,t,i),i};const ni=new Set(["order","coupon","contact"]);function nt(){const s=L();return s?.hyperion?.cartUrl??s?.cartUrl??""}class Ct extends x(v){constructor(){super(...arguments),this.section="order",this._shown=null,this._waiting=!1,this._waitTimer=null,this._retry=()=>{this._waiting||this._status()?.retry?.()},this._reload=()=>{window.location.reload()}}createRenderRoot(){return this}disconnectedCallback(){super.disconnectedCallback(),this._endWait()}_status(){return p().sectionStatus.get()[this.section]??null}willUpdate(){const e=this._status();if(e===this._shown)return;this._endWait();const t=e?.retryAt===void 0?0:e.retryAt-Date.now();t>0&&(this._waiting=!0,this._waitTimer=setTimeout(()=>{this._waitTimer=null,this._waiting=!1,this.requestUpdate()},t))}render(){const e=this._status();return e===null?u:a`
            <div role=${e.source==="action"?"alert":"status"}
                 tabindex="-1"
                 data-section-status
                 data-kind=${e.kind}
                 class="rounded-md border border-danger/40 bg-danger/5 p-3 flex flex-wrap items-start gap-x-3 gap-y-2 outline-none focus-visible:ring-2 focus-visible:ring-danger">
                <p class="flex-1 text-sm text-error-strong">${e.message}</p>
                ${this._renderAction(e)}
            </div>
        `}updated(){const e=this._status(),t=e!==null&&e!==this._shown;if(this._shown=e,t&&e.source==="action"&&ni.has(this.section)){const n=()=>{this.querySelector("[data-section-status]")?.focus()};this.closest("[inert]")!==null?setTimeout(n,0):n()}}_renderAction(e){if(e.kind==="quote-gone")return a`<a href=${nt()}
                           data-section-status-action
                           class="text-sm font-medium text-error-strong underline"
                           @click=${Jt}>${l("Hyperion_Checkout::return_to_cart")}</a>`;if(e.kind==="stock")return a`<a href=${nt()}
                           data-section-status-action
                           class="text-sm font-medium text-error-strong underline">${l("Hyperion_Checkout::error_stock_link")}</a>`;if(e.kind==="blocked")return a`<button type="button"
                                data-section-status-action
                                class="text-sm font-medium text-error-strong underline"
                                @click=${this._reload}>${l("Hyperion_Checkout::reload_page")}</button>`;if(!e.retry)return u;const t=e.kind==="order-unknown"?l("Hyperion_Checkout::check_again"):l("Hyperion_Checkout::retry");return a`<button type="button"
                            data-section-status-action
                            class="text-sm font-medium text-error-strong underline aria-disabled:opacity-50 aria-disabled:no-underline"
                            aria-disabled=${this._waiting?"true":"false"}
                            @click=${this._retry}>${t}</button>`}_endWait(){this._waitTimer!==null&&clearTimeout(this._waitTimer),this._waitTimer=null,this._waiting=!1}}ii([h({type:String})],Ct.prototype,"section");customElements.get("hc-section-status")||customElements.define("hc-section-status",Ct);/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const ri=Me(class extends De{constructor(){super(...arguments),this.key=u}render(s,e){return this.key=s,e}update(s,[e,t]){return e!==this.key&&(wt(s),this.key=e),t}}),St=new I.State(!1);let rt=null;function oi(){return St.get()||customElements.get("hc-captcha")!==void 0}function ai(){rt??=A(()=>import("./captcha-field-CDe-lNMR.js"),__vite__mapDeps([0,1,2]),import.meta.url).then(()=>{St.set(!0)}).catch(s=>{rt=null,console.error("[hyperion-checkout] the CAPTCHA field failed to load",s)})}const At=["pointerdown","keydown","touchstart"];let Et=!1;const de=new Set;function li(){for(const s of At)document.addEventListener(s,Pt,{capture:!0,passive:!0})}function Pt(){Et=!0;for(const e of At)document.removeEventListener(e,Pt,!0);const s=Array.from(de);de.clear(),s.forEach(e=>e())}function ci(s){return Et?(s(),()=>{}):(de.add(s),()=>{de.delete(s)})}li();class Ue extends x(v){constructor(){super(...arguments),this._detachField=null,this._attachedField=null,this._cancelMount=null,this._mounted=null,this._onAnswer=e=>{const{detail:t}=e;Qt(this.formId,t.value),t.value!==""&&Be(this.formId,null)}}createRenderRoot(){return this}disconnectedCallback(){super.disconnectedCallback(),this._releaseField(),this._releaseCheckbox()}render(){const e=Zt(p(),this.formId),t=L()?.hyperion?.captcha?.refreshUrl??"",n=this._checkboxAction();if(e?.isRequired!==!0&&n===null)return u;const i=e?.isRequired===!0&&oi();return e?.isRequired===!0&&!i&&ai(),a`
            <div class="space-y-3">
                ${e!==null&&i?a`
                    <hc-captcha form-id=${this.formId}
                                refresh-url=${t}
                                image-width=${e.imageWidth}
                                image-height=${e.imageHeight}
                                ?case-sensitive=${e.isCaseSensitive}
                                required
                                label=${l("Hyperion_Checkout::captcha_label")}
                                reload-label=${l("Hyperion_Checkout::captcha_reload")}
                                case-note=${l("Hyperion_Checkout::captcha_case_note")}
                                error=${ce(this.formId)??""}
                                @hyperion:captcha-change=${this._onAnswer}></hc-captcha>
                `:u}
                ${n!==null?ri(n,a`
                    <div class="min-h-[78px]" data-hc-recaptcha-checkbox=${n}></div>
                `):u}
            </div>
        `}updated(){this._syncField(),this._syncCheckbox()}_checkboxAction(){const e=this.recaptchaAction();return e!==null&&es(e)?.type==="v2-checkbox"?e:null}_syncField(){const e=this.querySelector("hc-captcha");e!==this._attachedField&&(this._releaseField(),e!==null&&(this._attachedField=e,this._detachField=ts(this.formId,{refresh:()=>e.refresh(),focus:()=>e.focus()})))}_releaseField(){this._detachField?.(),this._detachField=null,this._attachedField=null}_syncCheckbox(){const e=this.querySelector("[data-hc-recaptcha-checkbox]"),t=e===null?null:this._checkboxAction();this._mounted!==null&&(this._mounted.host!==e||this._mounted.action!==t)&&this._releaseCheckbox(),!(e===null||t===null||this._mounted!==null)&&(this._mounted={action:t,host:e},this._cancelMount=ci(()=>{this._cancelMount=null,ns(t,e).catch(n=>{console.warn("[hyperion-checkout] reCAPTCHA",n)})}))}_releaseCheckbox(){this._cancelMount?.(),this._cancelMount=null,this._mounted!==null&&(ss(this._mounted.action,this._mounted.host),this._mounted=null)}}class di extends Ue{constructor(){super(...arguments),this.formId="user_login"}recaptchaAction(){return"customer_login"}}class ui extends Ue{constructor(){super(...arguments),this.formId="sales_rule_coupon_request"}recaptchaAction(){return"coupon_code"}}class hi extends Ue{constructor(){super(...arguments),this.formId="payment_processing_request"}recaptchaAction(){return is(p())}}customElements.get("hc-login-captcha")||customElements.define("hc-login-captcha",di);customElements.get("hc-coupon-captcha")||customElements.define("hc-coupon-captcha",ui);customElements.get("hc-order-captcha")||customElements.define("hc-order-captcha",hi);/**
 * @license
 * Copyright 2018 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const F=s=>s??u;let ot=0;function pe(){return ot+=1,`hc-f${ot}`}function j(s,e){return e===""?s:`${s}-${e}`}var pi=Object.defineProperty,k=(s,e,t,n)=>{for(var i=void 0,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&pi(e,t,i),i};function z(s){return s===""?void 0:s}class $ extends v{constructor(){super(...arguments),this.label="",this.name="",this.value="",this.type="text",this.placeholder="",this.autocomplete="",this.required=!1,this.error="",this.warning="",this.hint="",this.inputmode="",this.idPrefix="",this.capitalize="",this.noSpellcheck=!1,this.enterHint="",this.announce=!1,this._ownIdPrefix=null,this._composing=!1}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-field")}get controlId(){return this.idPrefix!==""?j(this.idPrefix,this.name):(this._ownIdPrefix??=pe(),j(this._ownIdPrefix,this.name))}render(){const e=this.controlId,t=`${e}-msg`,n=this.error||this.warning||this.hint,i=this.error?"error":this.warning?"warning":"hint";return a`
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
                placeholder=${F(z(this.placeholder))}
                autocomplete=${F(z(this.autocomplete))}
                inputmode=${F(z(this.inputmode))}
                autocapitalize=${F(z(this.capitalize))}
                spellcheck=${F(this.noSpellcheck?"false":void 0)}
                enterkeyhint=${F(z(this.enterHint))}
                ?required=${this.required}
                aria-required=${this.required?"true":"false"}
                aria-invalid=${this.error?"true":"false"}
                aria-describedby=${F(n?t:void 0)}
                @input=${this._onInput}
                @change=${this._onChange}
                @compositionstart=${this._onCompositionStart}
                @compositionend=${this._onCompositionEnd}
                @blur=${this._onBlur}
            />
            <p id=${t}
               role=${F(this.announce?"alert":void 0)}
               data-tone=${i}
               class="hc-field-message ${this.error?"text-danger":this.warning?"text-warning-strong":"text-muted"}">${n}</p>
        `}_commit(e){e!==this.value&&(this.value=e,this.dispatchEvent(new CustomEvent("value-change",{detail:{value:e,name:this.name},bubbles:!0,composed:!0})))}_onInput(e){this._composing||e.isComposing===!0||this._commit(e.target.value)}_onChange(e){this._composing||this._commit(e.target.value)}_onCompositionStart(){this._composing=!0}_onCompositionEnd(e){this._composing=!1,this._commit(e.target.value)}_onBlur(e){this._composing=!1,this._commit(e.target.value),this.dispatchEvent(new CustomEvent("value-blur",{detail:{value:this.value,name:this.name},bubbles:!0,composed:!0}))}}k([h({type:String})],$.prototype,"label");k([h({type:String})],$.prototype,"name");k([h({type:String})],$.prototype,"value");k([h({type:String})],$.prototype,"type");k([h({type:String})],$.prototype,"placeholder");k([h({type:String})],$.prototype,"autocomplete");k([h({type:Boolean,reflect:!0})],$.prototype,"required");k([h({type:String})],$.prototype,"error");k([h({type:String})],$.prototype,"warning");k([h({type:String})],$.prototype,"hint");k([h({type:String})],$.prototype,"inputmode");k([h({type:String,attribute:"id-prefix"})],$.prototype,"idPrefix");k([h({type:String})],$.prototype,"capitalize");k([h({type:Boolean,attribute:"no-spellcheck"})],$.prototype,"noSpellcheck");k([h({type:String,attribute:"enter-hint"})],$.prototype,"enterHint");k([h({type:Boolean})],$.prototype,"announce");customElements.get("hc-text-input")||customElements.define("hc-text-input",$);var _i=Object.defineProperty,M=(s,e,t,n)=>{for(var i=void 0,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&_i(e,t,i),i};class q extends v{constructor(){super(...arguments),this.variant="primary",this.disabled=!1,this.softDisabled=!1,this.loading=!1,this.type="button",this.label="",this.describedBy=""}createRenderRoot(){return this}render(){const e="inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-accent",t=this.softDisabled&&!this.disabled&&!this.loading,n={primary:t?"bg-muted text-on-accent":"bg-accent text-on-accent hover:bg-accent/90",secondary:"bg-surface-raised text-brand border border-subtle hover:bg-subtle",ghost:"bg-transparent text-accent hover:underline"};let i="";this.loading?i="cursor-wait":this.disabled&&(i="opacity-50 cursor-not-allowed");const r=!this.disabled&&(t||this.loading);return a`
            <button
                type=${this.type}
                ?disabled=${this.disabled}
                aria-disabled=${r?"true":u}
                aria-busy=${this.loading?"true":u}
                aria-describedby=${this.describedBy!==""?this.describedBy:u}
                class="${e} ${n[this.variant]} ${i}"
                @click=${this._onClick}
            >
                ${this.loading?a`<span class="inline-block w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin"></span>`:null}
                ${this.label}
            </button>
        `}_onClick(e){(this.disabled||this.loading)&&(e.preventDefault(),e.stopPropagation())}}M([h({type:String})],q.prototype,"variant");M([h({type:Boolean})],q.prototype,"disabled");M([h({type:Boolean})],q.prototype,"softDisabled");M([h({type:Boolean})],q.prototype,"loading");M([h({type:String})],q.prototype,"type");M([h({type:String})],q.prototype,"label");M([h({type:String,attribute:"described-by"})],q.prototype,"describedBy");customElements.get("hc-button")||customElements.define("hc-button",q);var mi=Object.defineProperty,gi=Object.getOwnPropertyDescriptor,Ht=s=>{throw TypeError(s)},Ve=(s,e,t,n)=>{for(var i=gi(e,t),r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&mi(e,t,i),i},Ft=(s,e,t)=>e.has(s)||Ht("Cannot "+t),$e=(s,e,t)=>(Ft(s,e,"read from private field"),t?t.call(s):e.get(s)),xe=(s,e,t)=>e.has(s)?Ht("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(s):e.set(s,t),ke=(s,e,t,n)=>(Ft(s,e,"write to private field"),e.set(s,t),t),ee,te,se;const fi=800;function we(){return L()?.hyperion?.guestCheckoutLoginEnabled!==!1}function bi(){const s=L(),e=s?.hyperion?.forgotPasswordUrl||s?.forgotPasswordUrl||"";return e===""?null:as(e)}const at="hc-login-form",Ce="user_login";class _e extends x(v){constructor(){super(...arguments),xe(this,ee,!1),xe(this,te,!1),xe(this,se,!1),this._request=null,this._requestedValue=null,this._checkAfterTyping=rs(e=>{this._checkAvailability(e)},fi)}get _checking(){return $e(this,ee)}set _checking(e){ke(this,ee,e)}get _loginOpen(){return $e(this,te)}set _loginOpen(e){ke(this,te,e)}get _loginBusy(){return $e(this,se)}set _loginBusy(e){ke(this,se,e)}connectedCallback(){super.connectedCallback(),this.classList.add("hc-host")}disconnectedCallback(){super.disconnectedCallback(),this._dropPendingCheck(),this._loginBusy=!1}updated(){if(!this._loginBusy)return;const e=p().loginError.get()!==null;(e||ce(Ce)!==null)&&queueMicrotask(()=>this._endFailedLogin(e))}_endFailedLogin(e){this._loginBusy&&(this._loginBusy=!1,e&&(p().password.set(""),this.updateComplete.then(()=>{this.querySelector('input[name="password"]')?.focus({preventScroll:!0})})))}createRenderRoot(){return this}render(){const e=p(),t=e.email.get(),n=e.emailExists.get(),i=e.loginError.get();ce(Ce);const o=e.fieldErrors.get().email??"",d=we(),c=d&&n===!0;return a`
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
                                                aria-controls=${at}
                                                data-hyperion-login-open
                                                @click=${this._onLoginToggle}>
                                            ${l("Hyperion_Checkout::login_open")}
                                        </button>
                                    `:u}
                          </p>
                      `:u}
                ${c&&this._loginOpen?this._renderPasswordForm(i):u}
                <hc-section-status section="contact"></hc-section-status>
            </div>
        `}_renderPasswordForm(e){const t=p(),n=bi();return a`
            <form id=${at}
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
        `}_onLoginToggle(){this._loginOpen=!this._loginOpen,this._loginOpen&&this.updateComplete.then(()=>{this.querySelector('input[name="password"]')?.focus({preventScroll:!0})})}_onEmailInput(e){const t=p(),n=t.email.get()!==e.detail.value;t.email.set(e.detail.value);const i=Z(e.detail.value);if(i===null&&t.fieldErrors.get().email!==void 0){const r={...t.fieldErrors.get()};delete r.email,t.fieldErrors.set(r)}n&&this._onEmailValueChanged(e.detail.value,i===null)}_onEmailValueChanged(e,t){this._dropPendingCheck();const n=p();n.emailExists.set(!1),this._loginOpen=!1,n.password.get()!==""&&n.password.set(""),n.loginError.get()!==null&&n.loginError.set(null),t&&we()&&this._checkAfterTyping(e)}_dropPendingCheck(){this._checkAfterTyping.cancel(),this._request?.abort(),this._request=null,this._requestedValue=null,this._checking=!1}_checkAvailability(e){if(!we()||Z(e)!==null)return;const t=p();if(t.email.get()!==e||this._requestedValue===e)return;this._request?.abort();const n=new AbortController;this._request=n,this._requestedValue=e,this._checking=!0,os({customerEmail:e},{signal:n.signal}).then(i=>{n.signal.aborted||t.email.get()!==e||t.emailExists.set(!i)}).catch(()=>{this._request===n&&(this._requestedValue=null)}).finally(()=>{this._request===n&&(this._request=null,this._checking=!1)})}_onEmailBlur(e){const t=p(),n=Z(e.detail.value);if(n){const i={...t.fieldErrors.get()};i.email=l(n),t.fieldErrors.set(i)}this._checkAfterTyping.cancel(),this._checkAvailability(e.detail.value)}_onPasswordInput(e){const t=p();t.password.set(e.detail.value),t.loginError.get()&&t.loginError.set(null)}_onLoginSubmit(e){e.preventDefault(),!this._loginBusy&&(this._loginBusy=!0,p().loginError.set(null),Be(Ce,null),this.dispatchEvent(new CustomEvent("login-request",{bubbles:!0,composed:!0})))}_onContinueAsGuestClick(){const e=p();this._loginOpen=!1,e.emailExists.set(!1),e.password.set(""),e.loginError.set(null)}}ee=new WeakMap;te=new WeakMap;se=new WeakMap;Ve([P()],_e.prototype,"_checking");Ve([P()],_e.prototype,"_loginOpen");Ve([P()],_e.prototype,"_loginBusy");customElements.get("checkout-email")||customElements.define("checkout-email",_e);/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */class Oe extends De{constructor(e){if(super(e),this.it=u,e.type!==kt.CHILD)throw Error(this.constructor.directiveName+"() can only be used in child bindings")}render(e){if(e===u||e==null)return this._t=void 0,this.it=e;if(e===vt)return e;if(typeof e!="string")throw Error(this.constructor.directiveName+"() called with a non-string value");if(e===this.it)return this._t;this.it=e;const t=[e];return t.raw=t,this._t={_$litType$:this.constructor.resultType,strings:t,values:[]}}}Oe.directiveName="unsafeHTML",Oe.resultType=1;const yi=Me(Oe),vi=["p","br","strong","em","b","i","u","ul","ol","li","a","span","div","h1","h2","h3","h4","h5","h6"],$i=["href","title","rel","target"],xi=["http:","https:","mailto:","tel:"],Tt=new Set(["script","style","template","noscript","iframe","object","embed","svg","math","textarea","title","head"]);function Rt(s){const e=new DOMParser().parseFromString(`<div>${s}</div>`,"text/html");return{doc:e,root:e.body.firstElementChild}}function ki(s,e){try{return e.has(new URL(s,window.location.origin).protocol)}catch{return!1}}function wi(s,e,t){for(const o of Array.from(s.attributes)){const d=o.name.toLowerCase();t.linkAttributes.has(d)&&e.setAttribute(d,o.value)}const n=e.getAttribute("href")??"";n&&!ki(n.trim(),t.linkProtocols)&&e.removeAttribute("href");const i=e.getAttribute("target");i!==null&&i!=="_blank"&&e.removeAttribute("target");const r=e.getAttribute("href")??"";(/^https?:/i.test(r)||e.getAttribute("target")==="_blank")&&e.setAttribute("rel","noopener noreferrer")}function Ie(s,e,t,n){e.childNodes.forEach(i=>{if(i.nodeType===3){t.appendChild(s.createTextNode(i.textContent??""));return}if(i.nodeType!==1)return;const r=i,o=r.tagName.toLowerCase();if(Tt.has(o))return;if(!n.tags.has(o)){Ie(s,r,t,n);return}const d=s.createElement(o);o==="a"&&wi(r,d,n),Ie(s,r,d,n),t.appendChild(d)})}function Ci(s,e={}){const{doc:t,root:n}=Rt(String(s??""));if(!n)return"";const i=t.createElement("div");return Ie(t,n,i,{tags:new Set(e.tags??vi),linkAttributes:new Set(e.linkAttributes??$i),linkProtocols:new Set(e.linkProtocols??xi)}),i.innerHTML}function Si(s){const{doc:e,root:t}=Rt(String(s??""));return t?(t.querySelectorAll(Array.from(Tt).join(",")).forEach(n=>n.remove()),t.querySelectorAll("br").forEach(n=>n.replaceWith(e.createTextNode(", "))),(t.textContent??"").replace(/\s+/g," ").replace(/ ,/g,",").trim()):""}function Ai(s){return Ci(s)}class Ei extends HTMLElement{constructor(){super(...arguments),this.unbind=null}connectedCallback(){this.hidden=this.childElementCount===0,(L()?.hyperion?.extensions?.length??0)!==0&&A(()=>import("./slot-binding-CSymjklq.js"),__vite__mapDeps([3,4,1,2,5,6,7]),import.meta.url).then(e=>{this.isConnected&&this.unbind===null&&(this.unbind=e.bindSlotOutlet(this))}).catch(e=>{console.error("[hyperion-checkout] a checkout slot could not be bound",e)})}disconnectedCallback(){this.unbind?.(),this.unbind=null}}customElements.get("hc-slot-outlet")||customElements.define("hc-slot-outlet",Ei);const ue=new I.State(0);function Pi(){ue.set(ue.get()+1)}var Hi=Object.defineProperty,O=(s,e,t,n)=>{for(var i=void 0,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&Hi(e,t,i),i};class T extends v{constructor(){super(...arguments),this.label="",this.name="",this.value="",this.options=[],this.required=!1,this.error="",this.placeholder="",this.autocomplete="",this.idPrefix="",this._ownIdPrefix=null}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-field")}get controlId(){return this.idPrefix!==""?j(this.idPrefix,this.name):(this._ownIdPrefix??=pe(),j(this._ownIdPrefix,this.name))}render(){const e=this.controlId,t=`${e}-msg`,n=this.options.findIndex(i=>!i.separator&&i.value===this.value);return a`
            <label for=${e} class="hc-field-label text-brand">
                ${this.label}
                ${this.required?a`<span aria-hidden="true" class="text-danger">*</span>`:u}
            </label>
            <select
                id=${e}
                name=${this.name}
                class="hc-field-control ${this.error?"border-danger":"border-field"} bg-surface text-brand focus:outline-none focus:ring-2 focus:ring-accent"
                autocomplete=${F(this.autocomplete===""?void 0:this.autocomplete)}
                ?required=${this.required}
                aria-required=${this.required?"true":"false"}
                aria-invalid=${this.error?"true":"false"}
                aria-describedby=${F(this.error?t:void 0)}
                @change=${this._onChange}
                @blur=${this._onBlur}
            >
                ${this.placeholder?a`<option value="" ?selected=${n===-1}>${this.placeholder}</option>`:u}
                ${this.options.map((i,r)=>i.separator?a`<option disabled>${i.label}</option>`:a`
                          <option value=${i.value} ?selected=${r===n}>
                              ${i.label}
                          </option>
                      `)}
            </select>
            <p id=${t} data-tone="error" class="hc-field-message text-danger">${this.error}</p>
        `}updated(){const e=this.querySelector("select");e===null||e.value===this.value||(e.value=this.value,e.value!==this.value&&this.placeholder&&(e.value=""))}_onChange(e){const t=e.target;t.value!==this.value&&(this.value=t.value,this.dispatchEvent(new CustomEvent("value-change",{detail:{value:t.value,name:this.name},bubbles:!0,composed:!0})))}_onBlur(){this.dispatchEvent(new CustomEvent("value-blur",{detail:{value:this.value,name:this.name},bubbles:!0,composed:!0}))}}O([h({type:String})],T.prototype,"label");O([h({type:String})],T.prototype,"name");O([h({type:String})],T.prototype,"value");O([h({type:Array})],T.prototype,"options");O([h({type:Boolean,reflect:!0})],T.prototype,"required");O([h({type:String})],T.prototype,"error");O([h({type:String})],T.prototype,"placeholder");O([h({type:String})],T.prototype,"autocomplete");O([h({type:String,attribute:"id-prefix"})],T.prototype,"idPrefix");customElements.get("hc-select-input")||customElements.define("hc-select-input",T);var Fi=Object.defineProperty,me=(s,e,t,n)=>{for(var i=void 0,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&Fi(e,t,i),i};class X extends v{constructor(){super(...arguments),this.label="",this.name="",this.checked=!1,this.idPrefix="",this._ownIdPrefix=null}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-field")}get controlId(){return this.idPrefix!==""?j(this.idPrefix,this.name):(this._ownIdPrefix??=pe(),j(this._ownIdPrefix,this.name))}render(){const e=this.controlId;return a`
            <label for=${e} class="inline-flex items-center gap-2 cursor-pointer select-none">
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
        `}_onChange(e){const t=e.target;this.checked=t.checked,this.dispatchEvent(new CustomEvent("value-change",{detail:{checked:t.checked,name:this.name},bubbles:!0,composed:!0}))}}me([h({type:String})],X.prototype,"label");me([h({type:String})],X.prototype,"name");me([h({type:Boolean})],X.prototype,"checked");me([h({type:String,attribute:"id-prefix"})],X.prototype,"idPrefix");customElements.get("hc-checkbox")||customElements.define("hc-checkbox",X);var Ti=Object.defineProperty,Ri=Object.getOwnPropertyDescriptor,Ot=s=>{throw TypeError(s)},W=(s,e,t,n)=>{for(var i=n>1?void 0:n?Ri(e,t):e,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=(n?o(e,t,i):o(i))||i);return n&&i&&Ti(e,t,i),i},It=(s,e,t)=>e.has(s)||Ot("Cannot "+t),Se=(s,e,t)=>(It(s,e,"read from private field"),t?t.call(s):e.get(s)),Ae=(s,e,t)=>e.has(s)?Ot("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(s):e.set(s,t),Ee=(s,e,t,n)=>(It(s,e,"write to private field"),e.set(s,t),t),ie,ne,re;const qe=$t;function lt(){const s=E().directoryData;if(!s||typeof s!="object")return[];const e=[];for(const[t,n]of Object.entries(s)){if(!n||typeof n!="object")continue;const i=n,r=typeof i.name=="string"?i.name:t;e.push({id:t,name:r,is_region_required:i.is_region_required===!0,is_region_visible:i.is_region_visible!==!1})}return e.sort((t,n)=>t.name.localeCompare(n.name)),e}const Oi="─".repeat(10);function Ii(s){const e=s.map(n=>({value:n.id,label:n.name})),t=[];for(const n of E().hyperion?.topDestinations??[]){const i=s.find(r=>r.id===n);i&&!t.some(r=>r.value===n)&&t.push({value:i.id,label:i.name})}return t.length===0?e:[...t,{value:"",label:Oi,separator:!0},...e]}function Q(s){return s===""?[]:ps(qe().directoryData,s)}function ct(s,e){return s.trim().toLocaleLowerCase()===e.trim().toLocaleLowerCase()}class D extends x(v){constructor(){super(...arguments),this.mode="shipping",this.value=null,this.showSaveInAddressBook=!1,Ae(this,ie,{}),Ae(this,ne,{}),Ae(this,re,!1),this._validationBaseline=0}get _local(){return Se(this,ie)}set _local(e){Ee(this,ie,e)}get _touched(){return Se(this,ne)}set _touched(e){Ee(this,ne,e)}get _revealAll(){return Se(this,re)}set _revealAll(e){Ee(this,re,e)}createRenderRoot(){return this}willUpdate(e){e.has("value")&&this.value&&(this._local={...this.value}),(e.has("value")||e.has("showSaveInAddressBook"))&&this._initSaveInAddressBook(),!this._revealAll&&ue.get()>this._validationBaseline&&(this._revealAll=!0)}connectedCallback(){super.connectedCallback(),this.classList.add("hc-host"),this._validationBaseline=ue.get(),this.value&&Object.keys(this._local).length===0&&(this._local={...this.value});let e=!1;if(!this._local.country_id){const t=E().defaultCountryId;this._local={...this._local,country_id:t},e=!0}this._initSaveInAddressBook()&&(e=!0),e&&this._emit()}_initSaveInAddressBook(){if(typeof this._local.save_in_address_book=="boolean")return!1;const e=this._local.id!=null&&this._local.id!=="";return this._local={...this._local,save_in_address_book:this.showSaveInAddressBook&&!e},!0}get _idPrefix(){return`hc-${this.mode}`}_token(e){return`${this.mode} ${e}`}_lastTextField(e,t){return e.showVat?"vat_id":e.showFax!=="no"?"fax":e.showTelephone!=="no"?"telephone":t?"region":"city"}render(){const e=qe(),t=lt(),n=this._local.country_id??"",i=Q(n),r=t.find(S=>S.id===n),o=ls(n,e),d=i.length>0,c=r?.is_region_required===!0,_=r?.is_region_visible!==!1,g=this._idPrefix,b=this._lastTextField(e,_&&!d),f=S=>S===b?"":"next",y=this._local.street??[],m=[];for(let S=0;S<e.streetLines;S++)m.push(y[S]??"");const w=cs();return a`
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
                    .options=${Ii(t)}
                    .value=${n}
                    .required=${!0}
                    .error=${this._errorFor("country_id",!0)}
                    @value-change=${this._onCountryChange}
                    @value-blur=${this._onBlur}
                ></hc-select-input>

                ${m.map((S,H)=>a`
                        <hc-text-input
                            label=${H===0?l("Hyperion_Checkout::street_label_primary"):l("Hyperion_Checkout::street_label_additional",{n:String(H+1)})}
                            name=${`street_${H}`}
                            id-prefix=${g}
                            autocomplete=${this._token(`address-line${H+1}`)}
                            enter-hint="next"
                            .value=${S}
                            .required=${H===0}
                            .error=${H===0?this._errorFor("street"):""}
                            @value-change=${this._onStreetChange}
                            @value-blur=${this._onBlur}
                            data-index=${H}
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
                    ${this._renderRegion(i,c,_,e,f("region"))}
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

                ${ds.get()?.render(this._declaredFieldsHost())??u}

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
        `}_renderRegion(e,t,n,i,r){if(!n)return a`<div class="hc-field-placeholder" aria-hidden="true" data-hyperion-region-placeholder></div>`;const o=this._regionError(i);return e.length>0?a`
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
        `}_regionText(){const e=this._local.region;return typeof e=="string"?e:Xe(this._local)}_renderNameField(e,t,n){if(t.show==="no")return u;const i=t.show==="req",r=l(`Hyperion_Checkout::${e}_label`),o=this._local[e]??"",d=t.options??[];if(d.length>0){const c=d.includes(o)||o===""?d:[o,...d];return a`
                <div class="md:max-w-xs">
                    <hc-select-input
                        label=${r}
                        name=${e}
                        id-prefix=${this._idPrefix}
                        autocomplete=${this._token(n)}
                        placeholder=${l("Hyperion_Checkout::name_option_placeholder")}
                        .options=${c.map(_=>({value:_,label:_}))}
                        .value=${o}
                        .required=${i}
                        .error=${this._errorFor(e,i)}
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
                    .required=${i}
                    .error=${this._errorFor(e,i)}
                    @value-change=${this._onFieldChange}
                    @value-blur=${this._onBlur}
                ></hc-text-input>
            </div>
        `}_onNameSelectChange(e){this._touched={...this._touched,[e.detail.name]:!0},this._onFieldChange(e)}_declaredFieldsHost(){const e=this;return{mode:this.mode,idPrefix:this._idPrefix,get address(){return e._local},isTouched:t=>this._revealAll||this._touched[t]===!0,touch:t=>{this._touched[t]!==!0&&(this._touched={...this._touched,[t]:!0})},change:t=>{this._local=t,this._emit()}}}_errorFor(e,t=!1){if(!(this._revealAll||this._touched[e]===!0))return"";if(e==="street"){const r=this._local.street??[];return!r[0]||r[0].trim().length===0?l("Hyperion_Checkout::validation_required"):""}if(!t)return"";const i=this._local[e];return i==null?l("Hyperion_Checkout::validation_required"):typeof i=="string"&&i.trim().length===0?l("Hyperion_Checkout::validation_required"):""}_warningFor(e){if(e!=="postcode"||!(this._revealAll||this._touched[e]===!0))return"";const n=us(this._local.postcode,this._local.country_id??"",qe());return n===null?"":l("Hyperion_Checkout::validation_postcode",{example:n.examples.join(", ")})}_onFieldChange(e){this._local={...this._local,[e.detail.name]:e.detail.value},this._emit()}_onStreetChange(e){const n=e.target.getAttribute("data-index"),i=n?Number(n):0,r=[...this._local.street??[]];for(;r.length<i+1;)r.push("");r[i]=e.detail.value,this._local={...this._local,street:r},this._emit()}_regionError(e){return(this._revealAll||this._touched.region_id===!0||this._touched.region===!0)&&hs(this._local,e)?l("Hyperion_Checkout::validation_required"):""}_onCountryChange(e){const t=e.detail.value,n=this._local.country_id??"";if(t===n)return;const r=lt().find(_=>_.id===t)?.is_region_visible!==!1&&Q(n).length===0?Xe(this._local):"",o=Q(t);let d=null,c=null;if(r!=="")if(o.length===0)c=r;else{const _=o.find(g=>ct(g.name,r)||g.code!==""&&ct(g.code,r));_&&(d=String(_.id),c={region:_.name,region_code:_.code,region_id:Number(_.id)})}this._touched={...this._touched,country_id:!0},this._local={...this._local,country_id:t,region_id:d,region:c},this._emit()}_onRegionSelectChange(e){const n=Q(this._local.country_id??"").find(i=>String(i.id)===e.detail.value);this._touched={...this._touched,region_id:!0},this._local={...this._local,region_id:e.detail.value,region:n?{region:n.name,region_code:n.code,region_id:Number(n.id)}:null},this._emit()}_onBlur(e){const t=e.detail.name.startsWith("street_")?"street":e.detail.name;this._touched[t]!==!0&&(this._touched={...this._touched,[t]:!0})}_onSaveToggle(e){this._local={...this._local,save_in_address_book:e.detail.checked},this._emit()}_emit(){this.dispatchEvent(new CustomEvent("address-change",{detail:this._local,bubbles:!0,composed:!0}))}}ie=new WeakMap;ne=new WeakMap;re=new WeakMap;W([h({type:String})],D.prototype,"mode",2);W([h({type:Object})],D.prototype,"value",2);W([h({type:Boolean})],D.prototype,"showSaveInAddressBook",2);W([P()],D.prototype,"_local",1);W([P()],D.prototype,"_touched",1);W([P()],D.prototype,"_revealAll",1);customElements.get("address-form")||customElements.define("address-form",D);var qi=Object.defineProperty,Ni=(s,e,t,n)=>{for(var i=void 0,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&qi(e,t,i),i};function Bi(s){const e=L(),t=e?.directoryData?.[s],n=t&&typeof t=="object"?t.name:null;if(typeof n=="string"&&n!=="")return n;try{const i=(e?.hyperion?.locale??"en").replace("_","-");return new Intl.DisplayNames([i],{type:"region"}).of(s)??s}catch{return s}}class qt extends v{createRenderRoot(){return this}render(){const e=this.address,t=e.street.filter(i=>i.trim().length>0).join(", "),n=typeof e.region=="object"&&e.region?.region?e.region.region:"";return a`
            <div class="text-sm text-brand space-y-0.5">
                <p class="font-semibold">${_s(e)}</p>
                ${e.company?a`<p>${e.company}</p>`:null}
                <p>${t}</p>
                <p>
                    ${[e.city,n,e.postcode].filter(Boolean).join(", ")}
                </p>
                <p>${Bi(e.country_id)}</p>
                ${e.telephone?a`<p>${e.telephone}</p>`:null}
            </div>
        `}}Ni([h({type:Object})],qt.prototype,"address");customElements.get("address-card")||customElements.define("address-card",qt);var Li=Object.defineProperty,Mi=Object.getOwnPropertyDescriptor,Nt=s=>{throw TypeError(s)},Bt=(s,e,t,n)=>{for(var i=n>1?void 0:n?Mi(e,t):e,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=(n?o(e,t,i):o(i))||i);return n&&i&&Li(e,t,i),i},Lt=(s,e,t)=>e.has(s)||Nt("Cannot "+t),Di=(s,e,t)=>(Lt(s,e,"read from private field"),t?t.call(s):e.get(s)),Ui=(s,e,t)=>e.has(s)?Nt("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(s):e.set(s,t),Vi=(s,e,t,n)=>(Lt(s,e,"write to private field"),e.set(s,t),t),oe;const ji={firstname:"Hyperion_Checkout::firstname_label",lastname:"Hyperion_Checkout::lastname_label",prefix:"Hyperion_Checkout::prefix_label",middlename:"Hyperion_Checkout::middlename_label",suffix:"Hyperion_Checkout::suffix_label",company:"Hyperion_Checkout::company_label",country_id:"Hyperion_Checkout::country_label",street:"Hyperion_Checkout::street_label_primary",postcode:"Hyperion_Checkout::postcode_label",city:"Hyperion_Checkout::city_label",region:"Hyperion_Checkout::region_label",telephone:"Hyperion_Checkout::telephone_label",fax:"Hyperion_Checkout::fax_label"};function Y(s){return s!==null&&s.id!=null&&s.id!==""}class je extends x(v){constructor(){super(...arguments),this.mode="shipping",Ui(this,oe,!1),this._newAddressSeed=null,this._previous=null,this._openedAtConnect=!1,this._openNewForm=()=>{this._beginNewAddress(null)},this._closeNewForm=()=>{this._openedAtConnect=!1;const e=this._previous??this._firstUsable();this._showNewForm=!1,this._newAddressSeed=null,e!==null?this._selectSaved(e):this._clearSelection()}}get _showNewForm(){return Di(this,oe)}set _showNewForm(e){Vi(this,oe,e)}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.classList.add("hc-host"),this._adoptInitialState()}_adoptInitialState(){if(p().savedAddresses.get().length===0)return;const n=this._currentAddress(),i=n!==null&&Y(n)&&!be(n.country_id);if(n!==null&&!i){Y(n)||(this._showNewForm=!0,this._openedAtConnect=!0);return}const r=this._firstUsable();if(r){this._selectSaved(r);return}n!==null&&this._clearSelection(),this._showNewForm=!0,this._openedAtConnect=!0}_firstUsable(){return p().savedAddresses.get().find(e=>be(e.country_id))??null}willUpdate(){this._openedAtConnect&&Y(this._currentAddress())&&(this._showNewForm=!1,this._newAddressSeed=null,this._openedAtConnect=!1)}render(){const e=p(),t=e.savedAddresses.get(),n=this.mode==="shipping"?e.selectedShippingAddressId.get():e.selectedBillingAddressId.get();if(t.length===0)return a`
                <address-form
                    mode=${this.mode}
                    .showSaveInAddressBook=${!0}
                    .value=${this._seedForNewAddress()}
                    @address-change=${this._onNewAddressChange}
                ></address-form>
            `;const i=$t();return a`
            <div>
                <div class="hc-field-row hc-field-row-2"
                     role="radiogroup"
                     aria-label=${this.mode==="shipping"?l("Hyperion_Checkout::shipping_address_heading"):l("Hyperion_Checkout::billing_address_heading")}>
                    ${t.map(r=>be(r.country_id,i.directoryData)?this._renderCard(r,n,ms(r,i)):this._renderUnavailableCard(r))}
                </div>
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
        `}_renderCard(e,t,n){const i=e.id??"",r=i===t&&!this._showNewForm;return a`
            <div data-hyperion-address-card=${i}>
                <label class="flex h-full items-start gap-3 rounded-lg border p-3 cursor-pointer ${r?"border-accent bg-accent/5":"border-subtle bg-surface hover:border-accent"}">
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
        `}_fieldNames(e){return e.map(t=>{const n=ji[t];return n?l(n):t}).join(", ")}_currentAddress(){const e=p();return this.mode==="shipping"?e.shippingAddress.get():e.billingAddress.get()}_seedForNewAddress(){if(this._newAddressSeed===null){const t=p().customer.get(),n=this._currentAddress();this._newAddressSeed=n!==null&&!Y(n)?n:{country_id:E().defaultCountryId,street:[],city:"",firstname:t?.firstname??"",lastname:t?.lastname??"",telephone:n?.telephone??""}}return this._newAddressSeed}_beginNewAddress(e){this._openedAtConnect=!1;const t=this._currentAddress();this._previous=Y(t)?t:this._previous,this._newAddressSeed=e,this._showNewForm=!0,this.mode==="shipping"&&p().estimateState.set("idle")}_editSaved(e){const t={...e};delete t.id,delete t.customer_id,delete t.default_shipping,delete t.default_billing,delete t.inline,this._beginNewAddress(t)}_selectSaved(e){this._openedAtConnect=!1;const t=p();this._showNewForm=!1,this._newAddressSeed=null,this._previous=null,this.mode==="shipping"?(t.selectedShippingAddressId.set(e.id??null),t.shippingAddress.set(e)):(t.selectedBillingAddressId.set(e.id??null),t.billingAddress.set(e)),this.dispatchEvent(new CustomEvent("saved-address-select",{detail:{address:e,mode:this.mode},bubbles:!0,composed:!0}))}_clearSelection(){const e=p();this.mode==="shipping"?(e.selectedShippingAddressId.set(null),e.shippingAddress.set(null)):(e.selectedBillingAddressId.set(null),e.billingAddress.set(null))}_onNewAddressChange(e){const t=p(),n={...e.detail};delete n.id,delete n.customer_id,this.mode==="shipping"?(t.selectedShippingAddressId.set(null),t.shippingAddress.set(n)):(t.selectedBillingAddressId.set(null),t.billingAddress.set(n))}}oe=new WeakMap;Bt([h({type:String})],je.prototype,"mode",2);Bt([P()],je.prototype,"_showNewForm",1);customElements.get("address-selector")||customElements.define("address-selector",je);/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const dt=(s,e,t)=>{const n=new Map;for(let i=e;i<=t;i++)n.set(s[i],i);return n},he=Me(class extends De{constructor(s){if(super(s),s.type!==kt.CHILD)throw Error("repeat() can only be used in text expressions")}dt(s,e,t){let n;t===void 0?t=e:e!==void 0&&(n=e);const i=[],r=[];let o=0;for(const d of s)i[o]=n?n(d,o):o,r[o]=t(d,o),o++;return{values:r,keys:i}}render(s,e,t){return this.dt(s,e,t).values}update(s,[e,t,n]){const i=Zs(s),{values:r,keys:o}=this.dt(e,t,n);if(!Array.isArray(i))return this.ut=o,r;const d=this.ut??=[],c=[];let _,g,b=0,f=i.length-1,y=0,m=r.length-1;for(;b<=f&&y<=m;)if(i[b]===null)b++;else if(i[f]===null)f--;else if(d[b]===o[y])c[y]=B(i[b],r[y]),b++,y++;else if(d[f]===o[m])c[m]=B(i[f],r[m]),f--,m--;else if(d[b]===o[m])c[m]=B(i[b],r[m]),G(s,c[m+1],i[b]),b++,m--;else if(d[f]===o[y])c[y]=B(i[f],r[y]),G(s,i[b],i[f]),f--,y++;else if(_===void 0&&(_=dt(o,y,m),g=dt(d,b,f)),_.has(d[b]))if(_.has(d[f])){const w=g.get(o[y]),S=w!==void 0?i[w]:null;if(S===null){const H=G(s,i[b]);B(H,r[y]),c[y]=H}else c[y]=B(S,r[y]),G(s,i[b],S),i[w]=null;y++}else ve(i[f]),f--;else ve(i[b]),b++;for(;y<=m;){const w=G(s,c[m+1]);B(w,r[y]),c[y++]=w}for(;b<=f;){const w=i[b++];w!==null&&ve(w)}return this.ut=o,wt(s,c),vt}});function R(s,e){const t=typeof s=="string"?Number(s):s;if(!Number.isFinite(t))return e.pattern.replace("%s","");const n=e.integerRequired?0:Math.max(0,e.requiredPrecision??e.precision??2),i=Math.abs(t).toFixed(n),[r,o=""]=i.split("."),d=e.groupLength>0?e.groupLength:3,c=(r??"0").split("").reverse(),_=[];for(let f=0;f<c.length;f+=d)_.push(c.slice(f,f+d).reverse().join(""));_.reverse();let g=_.join(e.groupSymbol);o.length>0&&(g=`${g}${e.decimalSymbol}${o}`);const b=e.pattern.replace("%s",g);return t<0?`-${b}`:b}var Wi=Object.defineProperty,ge=(s,e,t,n)=>{for(var i=void 0,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&Wi(e,t,i),i};function Ne(s){return s.available!==!1&&!!s.method_code}class J extends v{constructor(){super(...arguments),this.selected=!1,this.disabled=!1,this.grouped=!1}createRenderRoot(){return this}render(){const e=this.method;if(!Ne(e))return this._renderError(e);const n=`hc-ship-${e.carrier_code}-${e.method_code}`,i=this.selected,r=i&&(E().hyperion?.shippingExtensions?.length??0)>0;return a`
            <label for=${n}
                   class="flex items-start justify-between gap-3 rounded-control border p-3 ${this.disabled?"cursor-default":"cursor-pointer"} ${i?"border-accent bg-accent/5":"border-subtle hover:border-accent bg-surface"}">
                <span class="flex min-w-0 items-start gap-3">
                    <input
                        id=${n}
                        type="radio"
                        name="shipping_method"
                        class="mt-0.5 h-4 w-4 shrink-0 text-accent focus:ring-2 focus:ring-accent"
                        .checked=${i}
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
        `}_priceLabel(e){const t=E(),n=V(),i=Number(e.price_incl_tax??e.amount??0),r=Number(e.price_excl_tax??e.amount??0);if(t.isDisplayShippingBothPrices&&i!==r)return l("Hyperion_Checkout::shipping_price_both",{excl:R(r,n),incl:R(i,n)});const o=t.isDisplayShippingPriceExclTax?r:i;return o===0?l("Hyperion_Checkout::shipping_free"):R(o,n)}_onSelect(){this.dispatchEvent(new CustomEvent("method-select",{detail:{carrier_code:this.method.carrier_code,method_code:this.method.method_code},bubbles:!0,composed:!0}))}}ge([h({type:Object})],J.prototype,"method");ge([h({type:Boolean})],J.prototype,"selected");ge([h({type:Boolean})],J.prototype,"disabled");ge([h({type:Boolean})],J.prototype,"grouped");customElements.get("shipping-method-row")||customElements.define("shipping-method-row",J);function Gi(s){const e=new Map;for(const i of s)Ne(i)&&e.set(i.carrier_code,(e.get(i.carrier_code)??0)+1);const t=new Set,n=[];for(const i of s){const r=Ne(i)&&(e.get(i.carrier_code)??0)>1;r&&!t.has(i.carrier_code)&&(t.add(i.carrier_code),n.push({key:`carrier:${i.carrier_code}`,heading:i.carrier_title})),n.push({key:`rate:${i.carrier_code}:${i.method_code}`,method:i,grouped:r})}return n}class zi extends x(v){createRenderRoot(){return this}render(){const e=p(),t=e.estimateState.get(),n=t==="idle"||t==="error"?[]:e.availableShippingMethods.get(),i=t==="loading",r=xt(e);let o="";return i?o=l(n.length>0?"Hyperion_Checkout::shipping_updating":"Hyperion_Checkout::shipping_calculating"):r&&(o=l("Hyperion_Checkout::shipping_none_available")),a`
            <div class="min-h-[6.25rem] space-y-2" data-estimate-state=${t}>
                ${t==="idle"?a`<p class="text-sm text-muted" data-shipping-methods-idle>
                          ${l("Hyperion_Checkout::shipping_waiting_for_address")}
                      </p>`:u}
                ${i&&n.length===0?a`
                          <div class="space-y-2" aria-hidden="true" data-shipping-methods-loading>
                              <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse"></div>
                              <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse"></div>
                          </div>
                      `:u}
                ${r?a`<p class="text-sm text-danger" data-shipping-methods-none>
                          ${l("Hyperion_Checkout::shipping_none_available")}
                      </p>`:u}
                ${n.length>0?this._renderRows(n,i):u}
                <hc-section-status section="shipping-methods"></hc-section-status>
            </div>
            <p class="sr-only" role="status" data-shipping-methods-progress>${o}</p>
        `}_renderRows(e,t){const n=p().selectedShippingMethod.get();return a`
            <div role="radiogroup"
                 aria-label=${l("Hyperion_Checkout::shipping_method_aria")}
                 aria-busy=${t?"true":u}
                 class="space-y-2 ${t?"opacity-60":""}">
                ${he(Gi(e),i=>i.key,i=>"heading"in i?a`<p class="pt-1 text-xs font-semibold uppercase tracking-wider text-muted"
                              aria-hidden="true"
                              data-shipping-carrier>${i.heading}</p>`:a`
                          <shipping-method-row
                              class="block"
                              .method=${i.method}
                              .grouped=${i.grouped}
                              .disabled=${t}
                              .selected=${n?.carrier_code===i.method.carrier_code&&n.method_code===i.method.method_code}
                              @method-select=${this._onSelect}
                          ></shipping-method-row>
                      `)}
            </div>
        `}_onSelect(e){C().selectShippingMethod(e.detail)}}customElements.get("shipping-method-list")||customElements.define("shipping-method-list",zi);function Yi(s){return a`<div class="rounded-control border border-subtle bg-surface p-3" data-shipping-address-replaced>
        <address-card .address=${s}></address-card>
    </div>`}function ut(){const s=p();return!s.isVirtual.get()&&(ys()!==null||Le(s))}class Ki extends x(v){constructor(){super(...arguments),this._modeControl=!1,this._openPolicy=()=>{const e=this.querySelector("dialog[data-hyperion-shipping-policy]");e&&(typeof e.showModal=="function"?e.showModal():e.setAttribute("open",""))},this._closePolicy=()=>{const e=this.querySelector("dialog[data-hyperion-shipping-policy]");e&&(typeof e.close=="function"?e.close():e.removeAttribute("open"))}}createRenderRoot(){return this}connectedCallback(){if(super.connectedCallback(),this.classList.add("hc-host"),(E().hyperion?.shippingExtensions?.length??0)>0&&!p().isVirtual.get()){const e=()=>A(()=>import("./shipping-extension-host-CYpfxlpf.js"),__vite__mapDeps([8,1,2,9,6,7,10]),import.meta.url);e().catch(()=>new Promise(t=>setTimeout(t,1e3)).then(e)).catch(t=>{console.error("[hyperion-checkout] the shipping extensions could not be loaded",t),gs(),this.requestUpdate()})}ut()?A(()=>import("./delivery-mode-D9vp_wv5.js"),__vite__mapDeps([11,1,2]),import.meta.url).then(()=>this.querySelector("delivery-mode")?.updateComplete).catch(e=>{console.error("[hyperion-checkout] the delivery mode control could not be loaded",e)}).finally(()=>this._releaseControlPlaceholder()):Je("delivery-mode")}disconnectedCallback(){super.disconnectedCallback(),I.subtle.untrack(()=>Re.get())?.disconnected?.()}_releaseControlPlaceholder(){ye("delivery-mode")!==null&&(Je("delivery-mode"),this.requestUpdate())}render(){const e=p();if(e.isVirtual.get())return null;const t=Re.get(),n=Le(e),i=ut()||this._modeControl;this._modeControl=i;let r;if(t!==null)r=t.address(n?u:this._renderEditor());else if(n){const o=fs();r=o===null?u:bs(o.id)??u}else e.shippingAddressOverride.get()!==null&&Qe(e)!==null?r=Yi(Qe(e)):r=this._renderEditor();return a`
            <div>
                ${i?a`${ye("delivery-mode")??u}<delivery-mode class="contents"></delivery-mode>`:u}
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
                              ${t?.afterMethods()??ye("shipping-extensions")??u}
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
                    ></address-form>`}_renderShippingPolicy(){const e=E().shippingPolicy;if(!e||!e.isEnabled)return u;const t=Ai(e.shippingPolicyContent??"");return t.trim()===""?u:a`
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
                        <div class="text-sm text-brand space-y-2 max-h-[60vh] overflow-y-auto">${yi(t)}</div>
                        <div class="flex justify-end">
                            <hc-button variant="secondary"
                                       .label=${l("Hyperion_Checkout::shipping_policy_close")}
                                       @click=${this._closePolicy}></hc-button>
                        </div>
                    </div>
                </dialog>
            </div>
        `}_onAddressChange(e){const t=p(),n=t.shippingAddress.get()?.country_id??"";t.shippingAddress.set(e.detail),n!==""&&e.detail.country_id!==n?C().estimateShippingNow():C().scheduleShippingEstimate()}_onFormFocusOut(e){const t=e.currentTarget,n=e.relatedTarget;t!==null&&n instanceof Node&&t.contains(n)||C().flushShippingForm()}_onSavedPick(){C().estimateShippingNow()}}customElements.get("checkout-shipping")||customElements.define("checkout-shipping",Ki);vs(()=>A(()=>import("./payment-host-x-pqlGrn.js").then(s=>s.m),__vite__mapDeps([12,1,2,9,6,7,5]),import.meta.url));var Xi=Object.defineProperty,We=(s,e,t,n)=>{for(var i=void 0,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&Xi(e,t,i),i};class fe extends x(v){constructor(){super(...arguments),this.row=null,this.unsupported=null,this.selected=!1,this._onRetryRow=()=>{const e=this.row;e!==null&&(U()?.retryRow(Ze(e.method.code,e.token)),this.requestUpdate())},this._onRetryEntry=()=>{const e=this.unsupported?.entry;e&&et().then(t=>t.retryEntry(e))}}createRenderRoot(){return this}render(){const e=U();if(this.unsupported!==null)return e===null?u:e.renderUnsupportedRow(this.unsupported,this._onRetryEntry);const t=this.row;if(t===null)return u;const n=t.method,i=t.token?`hc-pay-${t.token.key}`:`hc-pay-${n.code}`,r=t.token&&e!==null?e.tokenTitle(t):n.title;return a`
            <div class="rounded-md border ${this.selected?"border-accent bg-accent/5":"border-subtle bg-surface"}">
                <label for=${i}
                       class="flex items-start gap-3 p-3 cursor-pointer ${t.pending?"cursor-not-allowed":""}">
                    <input
                        id=${i}
                        type="radio"
                        name="payment_method"
                        class="mt-0.5 h-4 w-4 text-accent focus:ring-2 focus:ring-accent"
                        .checked=${this.selected}
                        ?disabled=${t.pending}
                        @change=${this._onSelect}
                    />
                    <span class="text-sm">
                        <span class="font-medium text-brand">${r}</span>
                    </span>
                </label>
                ${this.selected&&e!==null?e.renderRowBody(t,this._onRetryRow):u}
            </div>
        `}updated(){const e=this.row;if(!this.selected||e===null||this.unsupported!==null)return;const t=U();if(t===null){et().then(()=>this.requestUpdate(),o=>{console.error("[hyperion-checkout] the payment host could not be loaded",o)});return}const n=this.querySelector("[data-payment-body]");if(n===null)return;const i=Ze(e.method.code,e.token),r=t.elementFor({rowKey:i,entry:e.entry,method:{code:e.method.code,title:e.method.title},token:e.token});if(r===null){$s(e.entry);return}t.attach(n,i,r)}_onSelect(){const e=this.row;e!==null&&this.dispatchEvent(new CustomEvent("payment-select",{detail:{code:e.method.code,...e.token?{publicHash:e.token.publicHash}:{}},bubbles:!0,composed:!0}))}}We([h({attribute:!1})],fe.prototype,"row");We([h({attribute:!1})],fe.prototype,"unsupported");We([h({type:Boolean})],fe.prototype,"selected");customElements.get("payment-method-row")||customElements.define("payment-method-row",fe);class Ji extends x(v){constructor(){super(...arguments),this._last=null,this._announcement=""}createRenderRoot(){return this}render(){const e=p(),t=xs(e.availablePaymentMethods.get(),e.totals.get()),n=e.selectedPaymentMethod.get(),i=t.map(r=>r.code).join(",");return this._last!==null&&this._last.codes!==i&&this._last.selected!==null&&n===null?this._announcement=l("Hyperion_Checkout::payment_methods_updated"):this._last!==null&&this._last.codes!==i&&(this._announcement=""),this._last={codes:i,selected:n},a`
            <p class="sr-only" role="status" aria-live="polite" data-payment-methods-status>${this._announcement}</p>
            ${this._renderList(t)}
        `}_renderList(e){const t=p();ks(e);const n=ws(e),i=U();if(i!==null)for(const d of n)i.checkUsable(d.entry,d.method.code);const r=t.selectedPaymentMethod.get(),o=i!==null&&i.showsUnsupportedPayments()?i.unsupportedRows(t.availablePaymentMethods.get()):[];if(n.length===0&&o.length===0){if(t.quoteWritesPending.get()>0||t.isSettlingTotals.get()||t.isLoadingShippingMethods.get()||t.estimateState.get()==="loading")return a`
                    <div class="space-y-2"
                         aria-busy="true"
                         aria-label=${l("Hyperion_Checkout::payment_method_aria")}
                         data-payment-methods-loading>
                        <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse" aria-hidden="true"></div>
                        <div class="h-[2.875rem] rounded-control border border-subtle bg-surface-raised animate-pulse" aria-hidden="true"></div>
                    </div>
                `;if(e.length===0&&!t.isVirtual.get()&&t.appliedShippingMethod.get()===null){const c=xt(t);return a`<p class="text-sm text-muted" data-payment-methods-waiting>
                    ${c?l("Hyperion_Checkout::shipping_none_available"):l("Hyperion_Checkout::payment_waiting_for_shipping")}
                </p>`}return i?.reportHidden(e.filter(c=>Cs(c.code)!==null).map(c=>c.code)),a`<p class="text-sm text-danger" role="alert" data-payment-methods-none>
                ${l("Hyperion_Checkout::payment_none_available")}
            </p>`}return a`
            <div role="radiogroup"
                 aria-label=${l("Hyperion_Checkout::payment_method_aria")}
                 class="space-y-2">
                ${he(n,d=>d.token?.publicHash??d.method.code,d=>a`
                    <payment-method-row
                        class="block"
                        .row=${d}
                        .selected=${r===d.method.code&&(d.token===null||Ss(d.method.code)?.publicHash===d.token.publicHash)}
                        @payment-select=${this._onSelect}
                    ></payment-method-row>
                `)}
                ${o.length>0?he(o,d=>`unsupported:${d.method.code}`,d=>a`
                        <payment-method-row class="block" .unsupported=${d}></payment-method-row>
                    `):u}
            </div>
        `}_onSelect(e){const t=p();if(As(e.detail.code),e.detail.publicHash){Es(e.detail.code,e.detail.publicHash),t.selectedPaymentMethod.set(e.detail.code);return}t.selectedPaymentMethod.set(e.detail.code),C().savePaymentMethod()}}customElements.get("payment-method-list")||customElements.define("payment-method-list",Ji);class Qi extends x(v){createRenderRoot(){return this}render(){const e=p(),t=e.isVirtual.get(),n=Ps(e),i=Le(e),r=i||e.shippingAddressOverride.get()?.separateBilling===!0,o=e.billingAddress.get(),c=e.customer.get()!==null?a`<address-selector mode="billing"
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
                                        ${i?a`<p class="text-sm text-muted" data-billing-pickup-hint>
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
        `}_onToggle(e){p().billingSameAsShipping.set(e.detail.checked),C().invalidateBillingSync(),C().syncBillingAddress()}_onBillingChange(e){p().billingAddress.set(e.detail),C().invalidateBillingSync(),C().scheduleBillingSync()}_onSavedBillingPick(){C().invalidateBillingSync(),C().syncBillingAddress()}}customElements.get("checkout-payment")||customElements.define("checkout-payment",Qi);function ht(s,e,t,n,i){return e==="both"?[{code:`${s.code}_excl`,label:i.exclTax(s.title),value:t,kind:"regular"},{code:`${s.code}_incl`,label:i.inclTax(s.title),value:n,kind:"regular"}]:[{code:s.code,label:s.title,value:e==="including"?n:t,kind:"regular"}]}function pt(s,e){const t={code:"shipping",label:s,value:0,kind:"regular"};return e.shippingNotCalculated!==void 0&&(t.text=e.shippingNotCalculated),t}function Zi(s,e){const t=s.title??"";if(s.percent==null||!Number.isFinite(Number(s.percent)))return t;const n=e.percent?e.percent(Number(s.percent)):`${Number(s.percent)}%`;return t===""?n:`${t} (${n})`}function en(s,e,t){const n=Number(s.value);if(n===0&&!e.isZeroTaxDisplayed)return[];const i=[];if(e.isFullTaxSummaryDisplayed){const o=s.extension_attributes?.tax_grandtotal_details??[];for(const d of o)i.push({code:"tax_rate",label:(d.rates??[]).map(c=>Zi(c,t)).filter(c=>c!=="").join(", "),value:Number(d.amount??0),kind:"detail"})}return i.push({code:s.code,label:s.title,value:n,kind:"regular"}),i}const _t="grand_total",tn=["tax_subtotal","tax_shipping","weee","msrp"];function mt(s,e){if(s==null||Array.isArray(s)||!Object.hasOwn(s,e))return;const t=s[e];if(typeof t!="number"&&(typeof t!="string"||t.trim()===""))return;const n=Number(t);return Number.isFinite(n)?n:void 0}function sn(s,e){const t=mt(e,_t),n=t===void 0?Number.MAX_VALUE:t-.5;let i=-Number.MAX_VALUE;const r=s.map((o,d)=>{const c=mt(e,o.code);let _;return c!==void 0?(_=c,tn.includes(o.code)||(i=c)):_=o.code===_t?1/0:Math.min(i,n),{segment:o,position:_,index:d}});return r.sort((o,d)=>o.position===d.position?o.index-d.index:o.position<d.position?-1:1),r.map(o=>o.segment)}function gt(s,e,t,n={}){const i=[],r=n.shippingPending===!0,o=sn(s.total_segments,n.totalsSort),d=o.some(c=>c.code==="shipping");for(const c of o)switch(c.code){case"subtotal":i.push(...ht(c,e.reviewTotalsDisplayMode,Number(s.subtotal),Number(s.subtotal_incl_tax),t)),r&&!d&&i.push(pt(t.shippingTitle??"",t));break;case"shipping":r?i.push(pt(c.title||(t.shippingTitle??""),t)):c.value!==null&&c.value!==void 0&&i.push(...ht(c,e.reviewShippingDisplayMode,Number(s.shipping_amount),Number(s.shipping_incl_tax),t));break;case"tax":i.push(...en(c,e,t));break;case"grand_total":{const _=Number(c.value),g={code:c.code,label:c.title,value:_,kind:"grand"};r&&(g.provisional=!0),e.includeTaxInGrandTotal&&(i.push({code:"grand_total_excl",label:t.exclTax(c.title),value:_-Number(s.tax_amount),kind:"regular"}),g.label=t.inclTax(c.title)),i.push(g);break}default:{if(c.value===null||c.value===void 0)break;const _=Number(c.value);if(!Number.isFinite(_)||_===0)break;const g={code:c.code,label:c.title,value:_,kind:"regular"};_<0&&(g.tone="discount"),i.push(g)}}return i}function nn(s,e,t){return s==="excluding"?e:t}function Mt(s){return!s.isVirtual.get()&&s.appliedShippingMethod.get()===null&&s.optimisticTotals.get()===null}function Ge(s=p()){const e=s.totals.get(),t=s.optimisticTotals.get(),n=t??e;if(!n)return null;const i=n.total_segments.find(o=>o.code==="grand_total"),r=i?.value??n.grand_total;return{label:i?.title??"",text:R(r,V()),settled:t===null&&!s.isSettlingTotals.get()&&!Mt(s)}}function rn(s){try{return new Intl.NumberFormat(Fs(),{style:"percent",maximumFractionDigits:4}).format(s/100)}catch{return`${s}%`}}function on(){return{exclTax:s=>l("Hyperion_Checkout::total_excl_tax",{title:s}),inclTax:s=>l("Hyperion_Checkout::total_incl_tax",{title:s}),shippingNotCalculated:l("Hyperion_Checkout::shipping_not_calculated"),shippingTitle:l("Hyperion_Checkout::shipping_heading"),percent:rn}}const an={grand:"mt-auto flex items-center justify-between gap-3 pt-2 border-t border-subtle text-base font-bold text-heading",detail:"flex items-center justify-between gap-3 text-xs text-muted",regular:"flex items-center justify-between gap-3 text-sm text-brand"};function ln(s){const e=new Map;return s.map(t=>{const n=e.get(t.code)??0;e.set(t.code,n+1);const i=t.text===void 0?t.code:`${t.code}:text`;return{key:n===0?i:`${i}:${n}`,row:t}})}class cn extends x(v){constructor(){super(...arguments),this._seenGrand=null,this._announcement=""}createRenderRoot(){return this}render(){const e=p(),t=e.totals.get(),n=e.optimisticTotals.get()??t;if(!n)return null;const i=e.isSettlingTotals.get(),r=e.isVirtual.get(),o=E(),d=V(),c=on(),_={shippingPending:Mt(e),totalsSort:o.hyperion?.totalsSort},g=gt(n,o,c,_),b=t===null||t===n?g:gt(t,o,c,_),f=t===null?void 0:b.find(m=>m.kind==="grand");this._trackAnnouncement(f?`${f.label} ${R(f.value,d)}`:null,e.optimisticTotals.get()===null&&!i);const y=this._baseChargeNotice(n.base_currency_code,n.quote_currency_code,n.base_grand_total);return a`
            <dl class="flex flex-col gap-1.5 ${r?"min-h-[5.3125rem]":"min-h-[6.9375rem]"}"
                data-hyperion-totals>
                ${he(ln(g),m=>m.key,({row:m})=>{const w=m.kind==="grand"&&(i||m.provisional===!0);return a`
                        <div class="${an[m.kind]} ${m.tone==="discount"?"text-success":""}"
                             data-total=${m.code}
                             ?data-provisional=${w}
                             aria-busy=${m.kind==="grand"&&i?"true":u}>
                            <dt class="min-w-0 flex-1 truncate" title=${m.label}>${m.label}</dt>
                            <dd class="shrink-0 whitespace-nowrap text-right ${m.text!==void 0?"text-muted":""}">
                                ${m.text??R(m.value,d)}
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
        `}_shippingSummaries(e){const t=Re.get();return t!==null?t.summary():e.isVirtual.get()?u:Hs(e.selectedShippingMethod.get())}_trackAnnouncement(e,t){if(!(e===null||e===this._seenGrand)){if(this._seenGrand===null){this._seenGrand=e;return}t&&(this._announcement=l("Hyperion_Checkout::summary_updated",{total:e}),this._seenGrand=e)}}_baseChargeNotice(e,t,n){if(typeof e!="string"||typeof t!="string"||e===""||t===""||e===t)return null;const i=E().basePriceFormat??V();return l("Hyperion_Checkout::base_charge_notice",{amount:R(n,i)})}}customElements.get("summary-totals")||customElements.define("summary-totals",cn);function dn(s,e=!1){const t=s.weee_tax_applied;if(t==null||t==="")return[];let n;try{n=typeof t=="string"?JSON.parse(t):t}catch{return[]}if(!Array.isArray(n))return[];const i=[];for(const r of n){if(!r||typeof r!="object")continue;const o=r,d=Number(e?o.amount_incl_tax??o.amount:o.amount),c=Number(e?o.row_amount_incl_tax??o.row_amount:o.row_amount);!Number.isFinite(c)||c<=0||i.push({title:typeof o.title=="string"&&o.title!==""?o.title:l("Hyperion_Checkout::fpt_fallback_title"),amount:Number.isFinite(d)?d:0,rowAmount:c})}return i}var un=Object.defineProperty,Dt=(s,e,t,n)=>{for(var i=void 0,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&un(e,t,i),i};class ze extends v{constructor(){super(...arguments),this.eager=!1}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.hasAttribute("role")||this.setAttribute("role","listitem")}render(){const e=this.item,t=E(),n=this._imageFromConfig(t,String(e.item_id))??e.thumbnail??"",i=this._parseOptions(e.options),r=t.isWeeeEnabled?dn(e,t.reviewItemPriceDisplayMode==="including"):[],o=t.hyperion.itemMessages?.[String(e.item_id)],d=Array.isArray(o)?o.filter(c=>typeof c=="string"&&c!==""):[];return a`
            <div class="flex gap-3 py-2">
                ${n?a`<img src=${n}
                                alt=""
                                width="64"
                                height="64"
                                class="h-16 w-16 shrink-0 rounded-control border border-subtle object-cover bg-surface-raised"
                                loading=${this.eager?"eager":"lazy"}>`:a`<div class="h-16 w-16 shrink-0 rounded-control border border-subtle bg-surface-raised"></div>`}
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-medium text-brand line-clamp-2" title=${e.name}>${e.name}</p>
                    ${i.length>0?a`<ul class="text-xs text-muted space-y-0.5 mt-0.5">
                                ${i.map(c=>a`
                                    <li><span>${c.label}:</span> <span>${c.value}</span></li>
                                `)}
                            </ul>`:null}
                    ${r.length>0?a`<ul class="text-xs text-muted mt-0.5" data-hyperion-fpt>
                                ${r.map(c=>a`
                                    <li>${c.title}: ${R(c.rowAmount,V())}</li>
                                `)}
                            </ul>`:null}
                    <p class="text-xs text-muted mt-1">${l("Hyperion_Checkout::qty_label")} ${String(e.qty)}</p>
                    ${d.map(c=>a`
                        <p class="mt-1 text-xs font-medium text-muted" data-hyperion-item-message>${c}</p>
                    `)}
                </div>
                <div class="text-sm font-semibold text-brand whitespace-nowrap">
                    ${R(this._rowTotal(e,t),V())}
                </div>
            </div>
        `}_rowTotal(e,t){const n=Number(e.row_total),i=Number(e.row_total_incl_tax??e.row_total);return nn(t.reviewItemPriceDisplayMode,n,i)}_parseOptions(e){if(!e)return[];let t;if(typeof e=="string")try{const n=JSON.parse(e);t=Array.isArray(n)?n:[]}catch{return[]}else t=e;return t.map(n=>({label:String(n.label??""),value:Si(String(n.value??""))}))}_imageFromConfig(e,t){const i=e.imageData;if(!i||typeof i!="object")return null;const r=i[t];if(!r||typeof r!="object")return null;const o=r.src;return typeof o=="string"?o:null}}Dt([h({type:Object})],ze.prototype,"item");Dt([h({type:Boolean})],ze.prototype,"eager");customElements.get("summary-item")||customElements.define("summary-item",ze);var hn=Object.defineProperty,pn=Object.getOwnPropertyDescriptor,Ut=s=>{throw TypeError(s)},Vt=(s,e,t,n)=>{for(var i=pn(e,t),r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&hn(e,t,i),i},jt=(s,e,t)=>e.has(s)||Ut("Cannot "+t),ft=(s,e,t)=>(jt(s,e,"read from private field"),t?t.call(s):e.get(s)),bt=(s,e,t)=>e.has(s)?Ut("Cannot add the same private member more than once"):e instanceof WeakSet?e.add(s):e.set(s,t),yt=(s,e,t,n)=>(jt(s,e,"write to private field"),e.set(s,t),t),ae,le;const K="sales_rule_coupon_request";class Ye extends x(v){constructor(){super(...arguments),bt(this,ae,!1),bt(this,le,!1),this._appliedId=`${pe()}-coupon-applied`,this._onCodeInput=e=>{N.set(e.detail.value);const t=p();t.couponError.get()!==null&&t.couponError.set(null)},this._cancel=()=>{this._open=!1,N.set(""),p().couponError.set(null)},this._onSubmit=e=>{e.preventDefault(),N.get().trim()!==""&&this._apply()},this._apply=async()=>{if(this._busy)return;const e=p();if(Ts(e,K)&&Rs(e,K)===""){Be(K,l("Hyperion_Checkout::validation_required")),Os(K);return}this._busy=!0;let t;try{t=await C().applyCoupon(N.get().trim()),t&&(N.set(""),this._open=!1)}finally{this._busy=!1}t&&await this._keepFocus("[data-coupon-remove] button")},this._remove=async()=>{this._busy=!0;try{await C().removeCoupon()}finally{this._busy=!1}await this._keepFocus('input[name="coupon_code"], [data-coupon-toggle]')}}get _open(){return ft(this,ae)}set _open(e){yt(this,ae,e)}get _busy(){return ft(this,le)}set _busy(e){yt(this,le,e)}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),N.get().trim()!==""&&(this._open=!0)}render(){const e=p(),t=N.get(),n=e.appliedCoupon.get(),i=ce(K)===null?e.couponError.get():null;return n?a`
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
                    .error=${i??""}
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
            `}async _keepFocus(e){await this.updateComplete;const t=document.activeElement;if(t!==null&&t!==document.body&&t.isConnected)return;this.querySelector(e)===null&&await Promise.all(Array.from(this.querySelectorAll("hc-button, hc-text-input")).map(i=>i.updateComplete)),this.querySelector(e)?.focus({preventScroll:!0})}}ae=new WeakMap;le=new WeakMap;Vt([P()],Ye.prototype,"_open");Vt([P()],Ye.prototype,"_busy");customElements.get("coupon-form")||customElements.define("coupon-form",Ye);var _n=Object.defineProperty,mn=(s,e,t,n)=>{for(var i=void 0,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&_n(e,t,i),i};const gn=3;class Wt extends x(v){constructor(){super(...arguments),this.collapsible=!1}createRenderRoot(){return this}render(){return this.collapsible?this._renderCollapsible():a`
            <div class="rounded-card border border-subtle bg-surface-raised">
                ${this._renderContent()}
            </div>
        `}_renderCollapsible(){const e=p(),t=e.items.get().reduce((i,r)=>i+(Number(r.qty)||0),0),n=Ge(e);return a`
            <details class="group rounded-card border border-subtle bg-surface-raised">
                <summary class="flex h-[3.375rem] cursor-pointer list-none items-center justify-between gap-3 rounded-card px-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden"
                         data-hyperion-summary-bar>
                    <span class="flex min-w-0 items-center gap-2 text-sm font-medium text-brand">
                        <svg class="h-4 w-4 shrink-0 group-open:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                        </svg>
                        <span class="truncate">${Is("Hyperion_Checkout::summary_items",t)}</span>
                    </span>
                    <span class="shrink-0 text-base font-bold text-heading" data-hyperion-summary-bar-total>
                        ${n?.text??u}
                    </span>
                </summary>
                <div class="border-t border-subtle">
                    ${this._renderContent()}
                </div>
            </details>
        `}_renderContent(){const e=p().items.get(),t=E(),n=t.hyperion?.cartUrl||t.cartUrl;return a`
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
                    ${e.map((i,r)=>a`
                        <summary-item class="block" .item=${i} .eager=${r<gn}></summary-item>
                    `)}
                </div>
                <div class="border-t border-subtle pt-3">
                    <summary-totals></summary-totals>
                    <hc-slot-outlet name="summary-after-totals"></hc-slot-outlet>
                </div>
                <coupon-form class="block"></coupon-form>
                <hc-section-status section="coupon"></hc-section-status>
            </section>
        `}}mn([h({type:Boolean,reflect:!0})],Wt.prototype,"collapsible");customElements.get("order-summary")||customElements.define("order-summary",Wt);var fn=Object.defineProperty,Gt=(s,e,t,n)=>{for(var i=void 0,r=s.length-1,o;r>=0;r--)(o=s[r])&&(i=o(e,t,i)||i);return i&&fn(e,t,i),i};function bn(s){if(s===null)return!1;const e=Us(s);return(e===null?null:Vs(e).ownsPlaceOrder)??js(s)?.ownsPlaceOrder===!0}class Ke extends x(v){constructor(){super(...arguments),this._selectors=qs(),this._hint=null,this._invalid=[],this._onClick=async()=>{if(p().orderOutcome.get()!=="none")return;const e=await Ns();e.status==="blocked"&&await this._revealMissing(e.reason)}}createRenderRoot(){return this}willUpdate(){if(this._hint===null)return;const e=p();e.orderOutcome.get()!=="none"||e.sessionExpired.get()||e.quoteGone.get()||this._selectors.canPlaceOrder.get()?(this._hint=null,this._invalid=[]):this._hint===Bs()&&(this._hint=Ls(e,this._selectors))}render(){const e=p(),t=U();if(e.orderOutcome.get()==="placed"&&t!==null)return t.renderOrderPlaced(Ms(E().defaultSuccessPageUrl??""));if(bn(e.selectedPaymentMethod.get()))return u;const n=this._selectors.canPlaceOrder.get(),i=e.isPlacingOrder.get()||e.orderOutcome.get()==="placing",r=Ge(e);let o=l("Hyperion_Checkout::place_order");return i?o=l("Hyperion_Checkout::placing_order"):r!==null&&r.settled&&(o=l("Hyperion_Checkout::place_order_amount",{total:r.text})),a`
            <hc-button variant="primary"
                       class="block"
                       data-hyperion-place-order
                       .label=${o}
                       .softDisabled=${!n}
                       .loading=${i}
                       @click=${this._onClick}></hc-button>
            ${this._hint!==null?a`<p class="mt-2 text-sm text-danger"
                          role="status"
                          tabindex="-1"
                          data-place-order-hint>${this._hint}</p>`:u}
            ${this._hint!==null&&t!==null?t.renderErrorSummary(this._invalid):u}
        `}async _revealMissing(e){if(e==="busy"||e==="write-failed"||e==="outcome-unknown")return;const t=p();if(!this._selectors.emailValid.get()){const _=Z(t.email.get());_&&t.fieldErrors.set({...t.fieldErrors.get(),email:l(_)})}const n=document.activeElement;if(Pi(),this._hint=Ds(t,e),e==="updating")return;await this.updateComplete,await new Promise(_=>setTimeout(_,0));const i=this.closest("checkout-app")??document,r=Array.from(i.querySelectorAll('[aria-invalid="true"]'));this._invalid=U()?.invalidFieldsOf(r)??[];const o=document.activeElement,d=o!==null&&o!==n&&o!==document.body;(i.querySelector(d?'[aria-invalid="true"],:focus':'[aria-invalid="true"]')??this.querySelector("[data-place-order-hint]"))?.focus()}}Gt([P()],Ke.prototype,"_hint");Gt([P()],Ke.prototype,"_invalid");customElements.get("place-order-button")||customElements.define("place-order-button",Ke);class yn extends x(v){createRenderRoot(){return this}render(){const e=p(),t=e.globalError.get(),n=e.minimumOrderError.get();return!t&&!n?u:a`
            <div role="alert"
                 data-error-banner
                 class="rounded-md border border-danger/40 bg-danger/5 p-3 flex items-start gap-3">
                <p class="flex-1 text-sm text-error-strong">${t??n??""}</p>
                ${t?a`<button type="button"
                                   class="text-xs text-error-strong hover:underline"
                                   @click=${()=>e.globalError.set(null)}>
                              ${l("Hyperion_Checkout::dismiss")}
                          </button>`:u}
            </div>
        `}}customElements.get("error-banner")||customElements.define("error-banner",yn);function vn(){const s=L()?.hyperion;if(s?.loginUrl)return s.loginUrl;const e=s?.baseUrl??"/";return`${e.endsWith("/")?e:`${e}/`}customer/account/login/`}let $n=()=>A(()=>import("./loading-overlay-BwiB5fuX.js"),__vite__mapDeps([13,1,2]),import.meta.url),Pe=null;function He(){return Pe??=$n().catch(s=>{throw Pe=null,console.error("[hyperion-checkout] the order overlay could not be loaded",s),s}),Pe}function xn(){He().catch(He).catch(()=>{});let s;try{s=p()}catch{return}Ws(()=>s.sessionExpired.get()||s.isPlacingOrder.get(),e=>{!e||customElements.get("hc-session-expired")||He().catch(()=>{s.sessionExpired.get()&&Gs(vn())})})}function kn(s){const e=[];(s.isOrderLevelGiftOptionsEnabled===!0||s.isItemLevelGiftOptionsEnabled===!0)&&e.push(A(()=>import("./checkout-gift-message-YLehdK8a.js"),__vite__mapDeps([14,1,2]),import.meta.url));const t=s.checkoutAgreements;return t?.isEnabled&&(t.agreements?.length??0)>0&&e.push(A(()=>import("./checkout-agreements-CTisWOF_.js"),__vite__mapDeps([15,1,2]),import.meta.url)),Object.values(s.hyperion?.captcha?.forms??{}).some(i=>i?.isRequired===!0)&&e.push(A(()=>import("./captcha-field-CDe-lNMR.js"),__vite__mapDeps([0,1,2]),import.meta.url)),zs()&&e.push(A(()=>import("./hyperion-recaptcha-SvKhQSiw.js"),__vite__mapDeps([16,1,2,7]),import.meta.url)),(s.hyperion?.addressFields?.length??0)>0&&e.push(A(()=>import("./address-fields-Cz03ELTG.js"),__vite__mapDeps([17,1,2]),import.meta.url)),e.push(Ys()),xn(),Promise.all(e)}const wn=()=>A(()=>import("./runtime-CDmFjzkP.js"),__vite__mapDeps([18,1,2,9,6,7,10,4]),import.meta.url),Cn="(min-width: 1024px)",Fe="rounded-card border border-subtle bg-surface p-4 space-y-3",Te="text-lg font-bold text-heading tracking-tight";class zt extends x(v){constructor(){super(...arguments),this._wideLayout=null,this._onLayoutChange=()=>{this.requestUpdate()},this._onLoginRequest=async()=>{const{inlineLogin:e}=await A(async()=>{const{inlineLogin:t}=await import("./login-action-CI9I48A0.js");return{inlineLogin:t}},__vite__mapDeps([19,1,2]),import.meta.url);await e()}}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),typeof window.matchMedia=="function"&&(this._wideLayout=window.matchMedia(Cn),this._wideLayout.addEventListener("change",this._onLayoutChange))}disconnectedCallback(){this._wideLayout?.removeEventListener("change",this._onLayoutChange),this._wideLayout=null,super.disconnectedCallback()}render(){const e=p(),t=e.isVirtual.get(),n=e.customer.get()!==null,i=this._wideLayout?.matches??!1,r=Ge(e);return a`
            <div class="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 p-4">
                ${i?u:a`<order-summary class="block min-w-0" collapsible></order-summary>`}
                <div class="space-y-6 min-w-0" data-hyperion-checkout-sections>
                    <h1 class="text-3xl font-bold text-heading tracking-tight">
                        ${l("Hyperion_Checkout::checkout_heading")}
                    </h1>
                    <error-banner></error-banner>
                    <section aria-labelledby="hc-email-heading" class=${Fe}>
                        <h2 id="hc-email-heading" class=${Te}>
                            ${n?l("Hyperion_Checkout::signed_in_as"):l("Hyperion_Checkout::contact_heading")}
                        </h2>
                        ${n?a`<p class="text-sm text-muted">${e.email.get()}</p>`:a`<checkout-email class="block" @login-request=${this._onLoginRequest}></checkout-email>`}
                        <hc-slot-outlet name="after-email"></hc-slot-outlet>
                    </section>
                    ${t?null:a`
                              <section aria-labelledby="hc-shipping-heading" class=${Fe}>
                                  <h2 id="hc-shipping-heading" class=${Te}>
                                      ${l("Hyperion_Checkout::shipping_heading")}
                                  </h2>
                                  <checkout-shipping class="block"></checkout-shipping>
                              </section>
                          `}
                    <checkout-gift-message></checkout-gift-message>
                    <section aria-labelledby="hc-payment-heading" class=${Fe}>
                        <h2 id="hc-payment-heading" class=${Te}>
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
                            ${i?u:a`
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
                ${i?a`
                          <aside class="min-w-0 self-start" data-hyperion-summary-rail>
                              <order-summary class="block"></order-summary>
                          </aside>
                      `:u}
            </div>
            <loading-overlay></loading-overlay>
        `}}customElements.get("checkout-app")||customElements.define("checkout-app",zt);const En=Object.freeze(Object.defineProperty({__proto__:null,CheckoutApp:zt,loadExtensionRuntime:wn,loadOptionalSections:kn},Symbol.toStringTag,{value:"Module"}));export{P as a,Me as b,he as c,j as d,x as e,R as f,Pi as g,yi as h,De as i,Si as j,En as k,vn as l,h as n,F as o,Yi as r,Ai as s,kt as t,ue as v};
//# sourceMappingURL=checkout-app-Bo0XQnKd.js.map
