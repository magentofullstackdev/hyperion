var U=Object.defineProperty;var z=(n,t,e)=>t in n?U(n,t,{enumerable:!0,configurable:!0,writable:!0,value:e}):n[t]=e;var g=(n,t,e)=>z(n,typeof t!="symbol"?t+"":t,e);import{A as d,E as D,j as H,a as j,i as K,c as G,d as V,e as E,H as Y,r as X,b as c}from"./entry.BCeqiIZP.js";import{r as W,l as J,s as y,u as k,d as Z,t as tt}from"./header.DF6PKgZQ.js";import{hasSessionMarker as et,HEADER_STATE_EVENT as T}from"./page-lifecycle.BkArQZEq.js";/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const rt={CHILD:2},B=n=>(...t)=>({_$litDirective$:n,values:t});let Q=class{constructor(t){}get _$AU(){return this._$AM._$AU}_$AT(t,e,r){this._$Ct=t,this._$AM=e,this._$Ci=r}_$AS(t,e){return this.update(t,e)}update(t,e){return this.render(...e)}};/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */class S extends Q{constructor(t){if(super(t),this.it=d,t.type!==rt.CHILD)throw Error(this.constructor.directiveName+"() can only be used in child bindings")}render(t){if(t===d||t==null)return this._t=void 0,this.it=t;if(t===D)return t;if(typeof t!="string")throw Error(this.constructor.directiveName+"() called with a non-string value");if(t===this.it)return this._t;this.it=t;const e=[t];return e.raw=e,this._t={_$litType$:this.constructor.resultType,strings:e,values:[]}}}S.directiveName="unsafeHTML",S.resultType=1;const C=B(S);/**
 * @license
 * Copyright 2020 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const{I:Ct}=H,it={},nt=(n,t=it)=>n._$AH=t;/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const A=B(class extends Q{constructor(){super(...arguments),this.key=d}render(n,t){return this.key=n,t}update(n,[t,e]){return t!==this.key&&(nt(n),this.key=t),e}}),f="[data-hyperion-minicart-remove]",b="[data-hyperion-minicart-qty-step]",u="[data-hyperion-minicart-qty]",p="[data-hyperion-minicart-item]",st="[data-hyperion-minicart-update-url]",ot="[data-hyperion-minicart-footer]",at="[data-hyperion-minicart-count]",ht="[data-hyperion-minicart-continue]",lt="[data-hyperion-minicart-crosssell]",ct="[data-hyperion-notification]",dt="#hyperion-notification, [data-hyperion-notification]",q="#hyperion-cart-items",ut="hyperion-cart",pt=250,ft=15e3,$=["htmx:responseError","htmx:sendError","htmx:timeout"];function v(n){const t=n.getAttribute("step"),e=t===null||t===""?NaN:Number(t),r=Number.isFinite(e)&&e>0,s=t==="any"||r&&!Number.isInteger(e),i=o=>{const l=s?parseFloat(o):parseInt(o,10);return Number.isFinite(l)?Math.round(l*1e4)/1e4:NaN},a=i(n.getAttribute("min")),h=i(n.getAttribute("max"));return{parse:i,step:r?e:1,min:Number.isFinite(a)?a:s?0:1,minExclusive:!Number.isFinite(a)&&s,max:Number.isFinite(h)?h:1/0}}function w(n,t){return Number.isFinite(t)?n.minExclusive?t>n.min:t>=n.min:!1}const R=[["href","data-hyperion-href"],["aria-label","data-hyperion-aria-label"]];function O(n){for(const t of n.children)if(t.tagName==="A"&&t.getAttribute("slot")==="trigger")return t;return null}function F(){for(const n of document.cookie.split(";")){const t=n.trim();if(t.indexOf("form_key=")===0)return t.substring(9)}return""}function L(n){const t=document.createElement("template");return t.innerHTML=n,t}function N(n){const t=document.createElement("template");return t.content.append(...n),t.innerHTML}function mt(n){var a;const e=L(n).content,r=e.querySelector(ot),s=r?N([r]):"",i=((a=e.querySelector(at))==null?void 0:a.getAttribute("data-hyperion-minicart-count"))??null;return{list:N(Array.from(e.childNodes)),footer:s,count:i}}function _t(n){if(typeof n!="string"||!n.includes("data-hyperion-notification"))return"";const t=L(n).content.querySelector(ct);return((t==null?void 0:t.textContent)||"").replace(/\s+/g," ").trim()}function gt(n){const t=L(n);return t.content.querySelectorAll(dt).forEach(e=>e.remove()),t.innerHTML}function yt(n){var e;const t=((e=n.composedPath)==null?void 0:e.call(n)[0])??n.target;if(t&&typeof t.closest=="function"&&t.closest("dialog[open]"))return!0;try{return document.querySelector("dialog:modal")!==null}catch{return document.querySelector("dialog[open]")!==null}}let m=null;function bt(){const n=Array.from(document.querySelectorAll('link[rel="stylesheet"][data-hyperion-theme-css]'));if(n.length)return n;const t=document.querySelector('link[rel="stylesheet"][href*="/assets/entry."]');return t?[t]:[]}async function vt(n){const t=n.href;let e;try{e=new URL(t,document.baseURI).origin===window.location.origin}catch{e=!1}if(e)try{const r=await fetch(t,{credentials:"same-origin"});if(r.ok){const s=new CSSStyleSheet;return s.replaceSync(await r.text()),{sheet:s}}}catch{}return console.warn("[hyperion-mini-cart] the theme stylesheet could not be read, it is linked inside the drawer instead:",t),{href:t}}function wt(){return m||(m=Promise.all(bt().map(vt)),m)}class x extends j{constructor(){super(),this.count=0,this.triggerLabel="",this.triggerCountLabel="",this._countText="",this.emptyMessage="",this.closeLabel="",this.fragmentUrl="",this.triggerUrl="",this.removeConfirm="",this.titleLabel="Cart (%1)",this.errorLabel="We could not load your cart.",this.retryLabel="Try again",this.removeLabel="Remove",this.emptyLabel="",this.continueLabel="Continue shopping",this.crosssellLabel="You might also like",this._open=!1,this._loading=!1,this._parts=null,this._error=null,this._notice="",this._stale=!0,this._renderedPending=!1,this._onKeyDown=this._onKeyDown.bind(this),this._onCartChanged=()=>this._markStale(),this._hiddenSinceFetch=!1,this._onVisibility=()=>{document.visibilityState==="hidden"&&(this._hiddenSinceFetch=!0)},this._onHeaderState=()=>{this._hiddenSinceFetch&&this._dropBody(!0)},this._onPageShow=t=>{t.persisted&&this._dropBody(!1)},this._onBeforeSwap=this._onBeforeSwap.bind(this),this._onRequestError=this._onRequestError.bind(this),this._onCartAdded=this._onCartAdded.bind(this),this._onChannelMessage=this._onChannelMessage.bind(this),this._onShadowClick=this._onShadowClick.bind(this),this._onShadowChange=this._onShadowChange.bind(this),this._onIntent=this._onIntent.bind(this),this._onTriggerSlotChange=()=>this._neutralizeTriggerLink(),this._intentOptions={handleEvent:this._onIntent,passive:!0},this._pendingFocus=null,this._qtyLines=new Map}_neutralizeTriggerLink(){const t=O(this);if(!(!t||!t.hasAttribute("href"))){for(const[e,r]of R)t.hasAttribute(e)&&(t.setAttribute(r,t.getAttribute(e)),t.removeAttribute(e));t.setAttribute("role","presentation"),t.setAttribute("tabindex","-1")}}_restoreTriggerLink(){const t=O(this);if(!(!t||!t.hasAttribute("data-hyperion-href"))){for(const[e,r]of R)t.hasAttribute(r)&&(t.setAttribute(e,t.getAttribute(r)),t.removeAttribute(r));t.removeAttribute("role"),t.removeAttribute("tabindex")}}updated(t){t.has("_open")&&(this._open?(this.setAttribute("open",""),J(),y(!0,this)):t.get("_open")===!0&&(this.removeAttribute("open"),k(),y(!1,this))),t.has("_parts")&&this._parts&&(this._renderedPending=!0,this._labelCrosssell()),this._renderedPending&&this._open&&(this._renderedPending=!1,this.dispatchEvent(new CustomEvent("hyperion:rendered",{bubbles:!0,composed:!0,detail:{root:this.shadowRoot}})))}_labelCrosssell(){var e;const t=(e=this.shadowRoot)==null?void 0:e.querySelector(lt);!t||!this.crosssellLabel||t.hasAttribute("aria-label")||t.hasAttribute("aria-labelledby")||t.setAttribute("aria-label",this.crosssellLabel)}_observeBadge(){this._badgeObserver||(this._badgeObserver=new MutationObserver(()=>this._syncCountFromBadge()),this._badgeObserver.observe(this,{childList:!0,subtree:!0,characterData:!0}),this._syncCountFromBadge())}_syncCountFromBadge(t=!0){const e=this.querySelector("#hyperion-mini-cart-count");if(!e)return;const r=(e.textContent||"").trim();this._countText=r;const s=parseInt(r,10)||0;s!==this.count&&(this.count=s,t&&this._markStale())}_takeBadgeChanges(){var t;(t=this._badgeObserver)!=null&&t.takeRecords().length&&this._syncCountFromBadge(!1)}_triggerName(){const t=this._countText;if(!t)return this.triggerLabel;const e=this.triggerCountLabel;return e?e.includes("%1")?e.replace("%1",t):`${e} ${t}`:`${this.triggerLabel} ${t}`.trim()}_titleText(){var r;const t=this.titleLabel||this.triggerLabel||"",e=((r=this._parts)==null?void 0:r.count)??(this._countText||"0");return t.includes("%1")?t.replace("%1",e):t}_hasSession(){return this.count>0||et(document)}_markStale(){this._stale=!0,this._open&&!this._updating&&this._qtyLines.size===0&&this._fetchFragment()}refresh(){this._markStale()}_onIntent(){this._open||this._returningFocus||this._fetching||!this.fragmentUrl||this._parts&&!this._stale||this._hasSession()&&this._fetchFragment()}_onCartAdded(){this._markStale(),this._broadcast(),this.hasAttribute("data-open-after-add")&&!this._open&&(this._parts=null,this._error=null,this.openPanel())}_dropBody(t){this._stale=!0,!(!this._parts&&!this._error)&&(this._parts=null,this._error=null,!(!t||!this._open)&&(this._hasSession()&&(this._loading=!0),queueMicrotask(()=>{this._open?this._fetching||this._markStale():this._fetching||(this._loading=!1)})))}_onBeforeSwap(t){var s;const e=t.detail||{};if(!this._open||((s=e.requestConfig)==null?void 0:s.elt)!==this)return;const r=e.xhr;if(G(r)){e.serverResponse=gt(r.responseText),e.shouldSwap=!0,e.isError=!1;return}V(e)&&(t.preventDefault(),this._notice=E("errorGeneric")||this._notice)}_onRequestError(t){this._open&&t.target===this&&t.stopPropagation()}_onChannelMessage(t){var e;((e=t==null?void 0:t.data)==null?void 0:e.type)==="changed"&&(this._markStale(),document.dispatchEvent(new CustomEvent("hyperion:header-state-refresh")))}_broadcast(){var t;try{(t=this._channel)==null||t.postMessage({type:"changed"})}catch{}}_onShadowClick(t){const e=t.target.closest(b);if(e){t.preventDefault(),this._stepQty(e);return}if(t.target.closest(ht)){t.preventDefault(),this.close();return}const r=t.target.closest(f);if(!r)return;t.preventDefault();const s=r.getAttribute("data-remove-url");if(!s)return;const i=this.removeConfirm;(i?Y.ask(i,{confirmLabel:this.removeLabel||"Remove"}):Promise.resolve(!0)).then(h=>{h&&this._removeItem(s,r)})}_onShadowChange(t){const e=t.target.closest(u);if(!e)return;const r=v(e);this._queueQty(e,r,r.parse(e.value),u)}_stepQty(t){var o;const e=t.closest(p),r=e==null?void 0:e.querySelector(u);if(!r)return;const s=Math.sign(parseInt(t.getAttribute("data-hyperion-minicart-qty-step"),10)||0);if(s===0)return;const i=v(r),a=((o=this._qtyLines.get(this._itemIdOf(r)))==null?void 0:o.pending)??i.parse(r.value),h=Math.round(((Number.isFinite(a)?a:0)+s*i.step)*1e4)/1e4;!w(i,h)||h>i.max||this._queueQty(r,i,h,`${b.slice(0,-1)}="${t.getAttribute("data-hyperion-minicart-qty-step")}"]`)}_itemIdOf(t){var e;return((e=t.closest(p))==null?void 0:e.getAttribute("data-item-id"))||""}_queueQty(t,e,r,s){var l;const i=t.closest(p),a=(l=t.closest(st))==null?void 0:l.getAttribute("data-hyperion-minicart-update-url"),h=this._itemIdOf(t);let o=this._qtyLines.get(h);if(!i||!a||!h||!w(e,r)){t.value=String(o?o.pending:t.getAttribute("value")||"1");return}o||(o={url:a,pending:r,sent:null,confirmed:e.parse(t.getAttribute("value")),timer:null},this._qtyLines.set(h,o)),o.pending=r,this._notice="",this._pendingFocus={itemId:h,selector:s},this._paintQty(i,r),clearTimeout(o.timer),o.timer=setTimeout(()=>{o.timer=null,o.sent===null&&this._flushQty(h)},pt)}_paintQty(t,e){const r=t.querySelector(u);if(!r)return;const s=v(r);r.value=String(e);for(const i of t.querySelectorAll(b)){const a=Math.sign(parseInt(i.getAttribute("data-hyperion-minicart-qty-step"),10)||0),h=Math.round((e+a*s.step)*1e4)/1e4;i.disabled=!w(s,h)||h>s.max}}_itemOf(t){var e;return((e=this.shadowRoot)==null?void 0:e.querySelector(`${p}[data-item-id="${t}"]`))||null}_flushQty(t){var a;const e=this._qtyLines.get(t);if(!e||e.sent!==null||e.timer!==null)return;if(e.pending===e.confirmed){this._settleQty(t);return}const r={update_cart_action:"update_qty",[`cart[${t}][qty]`]:e.pending},s=window.htmx;if(!s||typeof s.ajax!="function"){this._qtyLines.delete(t),this._post(e.url,r,[]);return}e.sent=e.pending;const i=(a=this._itemOf(t))==null?void 0:a.querySelector(f);i&&(i.disabled=!0),this._ajax(e.url,r).then(h=>{if(this._qtyLines.get(t)===e){if(!h){this._refuseQty(t,e);return}e.confirmed=e.sent,e.sent=null,this._broadcast(),this._flushQty(t)}})}_refuseQty(t,e){clearTimeout(e.timer),this._qtyLines.delete(t);const r=this._itemOf(t);r&&Number.isFinite(e.confirmed)&&this._paintQty(r,e.confirmed),this._stale=!0,this._qtyLines.size===0&&this._markStale()}_settleQty(t){this._qtyLines.delete(t),this._qtyLines.size===0&&this._markStale()}_repaintPendingQty(){for(const[t,e]of this._qtyLines){const r=this._itemOf(t);r&&this._paintQty(r,e.pending)}}_removeItem(t,e){var i,a;const r=this._itemIdOf(e);clearTimeout((i=this._qtyLines.get(r))==null?void 0:i.timer),this._qtyLines.delete(r);const s=Array.from(((a=this.shadowRoot)==null?void 0:a.querySelectorAll(f))??[]);this._pendingFocus={removeIndex:Math.max(0,s.indexOf(e))},this._notice="",this._post(t,{},[e])}_ajax(t,e){const r=window.htmx,s=document.querySelector(q);let i=null;const a=o=>{var l;i||(i=((l=o==null?void 0:o.detail)==null?void 0:l.xhr)??null)};this.addEventListener("htmx:beforeSend",a);let h;try{h=r.ajax("POST",t,{source:this,target:s?q:this,swap:s?"outerHTML":"none",values:{...e,form_key:F()}})}catch(o){h=Promise.reject(o)}finally{this.removeEventListener("htmx:beforeSend",a)}return Promise.resolve(h).then(()=>{const o=i?Number(i.status):200,l=o>=200&&o<300;return l||(this._notice=_t(i==null?void 0:i.responseText)||(this._open?X({xhr:i}):"")||this._notice),l},()=>(this._open&&(this._notice=E("errorNetwork")||this._notice),!1))}_post(t,e,r){const s=window.htmx;if(!s||typeof s.ajax!="function"){const i=document.createElement("form");i.method="post",i.action=t;for(const[a,h]of Object.entries({...e,form_key:F()})){const o=document.createElement("input");o.type="hidden",o.name=a,o.value=String(h),i.appendChild(o)}document.body.appendChild(i),i.submit();return}r.forEach(i=>{i.disabled=!0}),this._updating=!0,this._ajax(t,e).then(i=>{r.forEach(a=>{a.disabled=!1}),this._updating=!1,i&&this._broadcast(),this._markStale()})}_restorePendingFocus(){var h,o;const t=this._pendingFocus;if(!t)return;this._pendingFocus=null;const e=this.shadowRoot;if(!e)return;const r=e.querySelector('[part="close"]');if(t.retry){(h=e.querySelector("[data-hyperion-minicart-retry]")||r)==null||h.focus();return}if(t.removeIndex!==void 0){const l=Array.from(e.querySelectorAll(f));(o=l[t.removeIndex]||l[t.removeIndex-1]||r)==null||o.focus();return}const s=e.querySelector(`${p}[data-item-id="${t.itemId}"]`);if(!s)return;const i=s.querySelector(t.selector),a=i&&!i.disabled?i:s.querySelector(u);a==null||a.focus()}_fetchFragment(){return this.fragmentUrl?this._fetching?(this._refetchQueued=!0,this._fetching):(this._takeBadgeChanges(),this._hasSession()?(this._fetching=this._fetchFragmentOnce().finally(()=>(this._fetching=null,this._refetchQueued?(this._refetchQueued=!1,this._fetchFragment()):this.updateComplete.then(()=>{this._repaintPendingQty(),this._restorePendingFocus()}))),this._fetching):(this._parts=null,this._error=null,this._stale=!1,this._loading=!1,Promise.resolve())):(this._loading=!1,Promise.resolve())}async _fetchFragmentOnce(){this._loading=!0,this._hiddenSinceFetch=!1;const t=typeof AbortController=="function"?new AbortController:null,e=t?setTimeout(()=>t.abort(),ft):0;try{const r=await fetch(this.fragmentUrl,{credentials:"same-origin",headers:{Accept:"text/html, */*;q=0.8","HX-Request":"true"},signal:t==null?void 0:t.signal});if(!r.ok){this._fail(r.status);return}this._parts=mt(await r.text()),this._stale=!1,this._error=null}catch{this._fail(0)}finally{clearTimeout(e),this._loading=!1}}_fail(t){this._error={status:t},this.dispatchEvent(new CustomEvent("hyperion-mini-cart-error",{bubbles:!0,composed:!0,detail:{status:t}}))}_retry(){this._pendingFocus={retry:!0},this._stale=!0,this._fetchFragment()}async openPanel(t){t&&t.preventDefault(),Z(),this._open=!0;const e=this._adoptSharedTailwind();Promise.resolve(e).then(()=>requestAnimationFrame(()=>{var s,i;const r=this.shadowRoot;!this._open||!r||!this.isConnected||(s=r.querySelector('[part="panel"]'))!=null&&s.contains(r.activeElement)||(i=r.querySelector('[part="close"]'))==null||i.focus()})),this.fragmentUrl&&(this._fetching&&await this._fetching,(!this._parts||this._stale)&&await this._fetchFragment()),await e}close(){var t,e;this._open=!1,this._notice="",this._returningFocus=!0;try{(e=(t=this.shadowRoot)==null?void 0:t.querySelector('[part="trigger"]'))==null||e.focus({preventScroll:!0})}finally{this._returningFocus=!1}}_onKeyDown(t){var e;if(this._open){if(t.key==="Escape"){if(yt(t))return;this.close();return}if(t.key==="Tab"&&t.currentTarget===this){const r=(e=this.shadowRoot)==null?void 0:e.querySelector('[part="panel"]');r&&tt(t,r)}}}connectedCallback(){super.connectedCallback(),this._adoptSharedTailwind(),this._neutralizeTriggerLink(),this.addEventListener("keydown",this._onKeyDown),document.addEventListener("keydown",this._onKeyDown),document.addEventListener("hyperion:cart-changed",this._onCartChanged),document.addEventListener("hyperion:cart-added",this._onCartAdded),document.addEventListener(T,this._onHeaderState),document.addEventListener("visibilitychange",this._onVisibility),window.addEventListener("pageshow",this._onPageShow),document.addEventListener("htmx:beforeSwap",this._onBeforeSwap,!0);for(const t of $)this.addEventListener(t,this._onRequestError);if(typeof BroadcastChannel=="function"&&!this._channel)try{this._channel=new BroadcastChannel(ut),this._channel.addEventListener("message",this._onChannelMessage)}catch{this._channel=null}this._observeBadge(),this.updateComplete.then(()=>{var t,e;(t=this.shadowRoot)==null||t.addEventListener("click",this._onShadowClick),(e=this.shadowRoot)==null||e.addEventListener("change",this._onShadowChange)})}async _adoptSharedTailwind(){if(!(!this.shadowRoot||this._tailwindAdopted))return this._adopting?this._adopting:(this._adopting=(async()=>{const t=await wt(),e=this.shadowRoot;if(!e||this._tailwindAdopted)return;const r=e.adoptedStyleSheets||[],s=t.map(i=>i.sheet).filter(i=>i&&!r.includes(i));s.length&&(e.adoptedStyleSheets=[...r,...s]);for(const i of t){if(!i.href||Array.from(e.querySelectorAll("link[data-hyperion-theme-copy]")).some(o=>o.getAttribute("href")===i.href))continue;const h=document.createElement("link");h.rel="stylesheet",h.href=i.href,h.setAttribute("data-hyperion-theme-copy",""),e.appendChild(h)}this._tailwindAdopted=t.length>0})().finally(()=>{this._adopting=null}),this._adopting)}disconnectedCallback(){var t,e;super.disconnectedCallback(),this.removeEventListener("keydown",this._onKeyDown),document.removeEventListener("keydown",this._onKeyDown),document.removeEventListener("hyperion:cart-changed",this._onCartChanged),document.removeEventListener("hyperion:cart-added",this._onCartAdded),document.removeEventListener(T,this._onHeaderState),document.removeEventListener("visibilitychange",this._onVisibility),window.removeEventListener("pageshow",this._onPageShow),document.removeEventListener("htmx:beforeSwap",this._onBeforeSwap,!0);for(const r of $)this.removeEventListener(r,this._onRequestError);this._channel&&(this._channel.removeEventListener("message",this._onChannelMessage),this._channel.close(),this._channel=null),(t=this.shadowRoot)==null||t.removeEventListener("click",this._onShadowClick),(e=this.shadowRoot)==null||e.removeEventListener("change",this._onShadowChange);for(const r of this._qtyLines.values())clearTimeout(r.timer);this._qtyLines.clear(),this._badgeObserver&&(this._badgeObserver.disconnect(),this._badgeObserver=null),this._open&&(k(),y(!1,this)),this._restoreTriggerLink()}_renderError(){return c`
            <div role="alert" part="error" data-hyperion-minicart-error
                 class="m-4 rounded border border-error/40 bg-error/10 px-3 py-2 text-sm text-error-strong">
                <p class="font-medium">${this.errorLabel}</p>
                <div class="mt-2 flex flex-wrap items-center gap-3">
                    <button type="button" data-hyperion-minicart-retry @click=${this._retry}
                            class="inline-flex min-h-11 items-center justify-center rounded border border-subtle bg-surface px-4
                                   font-medium text-secondary hover:border-primary hover:text-primary
                                   focus:outline-none focus:ring-2 focus:ring-primary">
                        ${this.retryLabel}
                    </button>
                    ${this.triggerUrl&&this.triggerLabel?c`
                        <a href="${this.triggerUrl}"
                           class="inline-flex min-h-11 items-center font-medium text-error-strong underline underline-offset-2
                                  focus:outline-none focus:ring-2 focus:ring-primary rounded">
                            ${this.triggerLabel}
                        </a>`:d}
                </div>
            </div>`}_renderNotice(){return c`
            <p role="alert" part="notice" data-hyperion-minicart-notice
               class="m-4 mb-0 rounded border border-error/40 bg-error/10 px-3 py-2 text-sm font-medium text-error-strong">
                ${this._notice}
            </p>`}_renderEmpty(){return c`
            <div class="flex flex-col items-center gap-4 px-6 py-10 text-center" data-hyperion-minicart-empty>
                <svg class="w-12 h-12 text-muted" fill="none" stroke="currentColor" stroke-width="1.5"
                     viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"/>
                </svg>
                <p class="text-sm text-muted"><slot name="empty-message">${this.emptyLabel||this.emptyMessage||"Your cart is empty."}</slot></p>
                <button type="button" data-hyperion-minicart-continue
                        class="inline-flex min-h-11 items-center justify-center rounded bg-primary px-5 text-sm font-medium
                               text-on-primary hover:bg-primary-hover
                               focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2">
                    ${this.continueLabel}
                </button>
            </div>`}_renderBody(){const t=this._notice?this._renderNotice():d,e=this._error?this._renderError():d;return this._parts?c`${t}${e}${A(this._parts,C(this._parts.list))}`:this._error?e:this._loading?c`<slot name="loading"></slot>`:this._renderEmpty()}render(){var t;return c`
            <button
                part="trigger"
                aria-label="${this._triggerName()}"
                aria-haspopup="dialog"
                aria-expanded="${this._open}"
                aria-controls="hyperion-mini-cart-panel"
                @click=${this.openPanel}
                @pointerenter=${this._intentOptions}
                @focusin=${this._intentOptions}
                @touchstart=${this._intentOptions}
            >
                <slot name="trigger" @slotchange=${this._onTriggerSlotChange}></slot>
            </button>
            <div
                part="backdrop"
                aria-hidden="${!this._open}"
                @click=${this.close}
            ></div>
            <aside
                part="panel"
                id="hyperion-mini-cart-panel"
                role="dialog"
                aria-modal="true"
                aria-labelledby="hyperion-mini-cart-title"
                aria-hidden="${!this._open}"
                ?inert=${!this._open}
            >
                <header part="header">
                    <p part="title" id="hyperion-mini-cart-title" data-hyperion-minicart-title>${this._titleText()}</p>
                    <button type="button" part="close" aria-label="${this.closeLabel}" @click=${this.close}>
                        <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"
                             viewBox="0 0 24 24" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                        </svg>
                    </button>
                </header>
                <div part="item-list" data-hyperion-minicart-list>
                    ${this._renderBody()}
                </div>
                <footer part="footer">
                    ${(t=this._parts)!=null&&t.footer?A(this._parts,C(this._parts.footer)):d}
                    <slot name="footer"></slot>
                </footer>
            </aside>
        `}}g(x,"properties",{count:{type:Number,reflect:!0},triggerLabel:{type:String,attribute:"trigger-label"},triggerCountLabel:{type:String,attribute:"trigger-count-label"},emptyMessage:{type:String,attribute:"empty-message"},closeLabel:{type:String,attribute:"close-label"},fragmentUrl:{type:String,attribute:"fragment-url"},triggerUrl:{type:String,attribute:"trigger-url"},removeConfirm:{type:String,attribute:"remove-confirm"},titleLabel:{type:String,attribute:"title-label"},errorLabel:{type:String,attribute:"error-label"},retryLabel:{type:String,attribute:"retry-label"},removeLabel:{type:String,attribute:"remove-label"},emptyLabel:{type:String,attribute:"empty-label"},continueLabel:{type:String,attribute:"continue-label"},crosssellLabel:{type:String,attribute:"crosssell-label"},_countText:{state:!0},_open:{state:!0},_loading:{state:!0},_parts:{state:!0},_error:{state:!0},_notice:{state:!0}}),g(x,"styles",[K`
        :host {
            --panel-width: 32rem;
            --panel-background: rgb(var(--color-surface));
            --panel-overshoot-color: rgb(var(--color-surface));
            --panel-header-background: rgb(var(--color-surface));
            --panel-text-color: rgb(var(--color-secondary));
            --panel-focus-ring: rgb(var(--color-primary));
            --panel-shadow: 0 10px 40px rgba(0, 0, 0, 0.25);
            --backdrop-color: rgba(0, 0, 0, 0.5);
            /* The drawer enters at the first duration and leaves at the
               second (motion tokens of the shared package). */
            --transition-duration: var(--hyperion-motion-slow);
            --transition-exit-duration: var(--hyperion-motion-base);
            display: inline-block;
        }

        [part="trigger"] {
            background: transparent;
            border: none;
            cursor: pointer;
            color: var(--panel-text-color);
            display: inline-flex;
            align-items: center;
            gap: 0.375rem;
            padding: 0.5rem;
        }

        [part="trigger"]:focus-visible {
            outline: 2px solid var(--panel-focus-ring);
            outline-offset: 2px;
        }

        [part="backdrop"] {
            position: fixed;
            inset: 0;
            background: var(--backdrop-color);
            opacity: 0;
            visibility: hidden;
            transition: opacity var(--transition-exit-duration) var(--hyperion-ease-in), visibility var(--transition-exit-duration);
            z-index: 9998;
        }

        :host([open]) [part="backdrop"] {
            opacity: 1;
            visibility: visible;
            transition: opacity var(--transition-duration) var(--hyperion-ease-out), visibility 0s;
        }

        [part="panel"] {
            position: fixed;
            top: 0;
            right: 0;
            bottom: 0;
            /* 100% of the viewport minus the scrollbar: a viewport unit
               includes the scrollbar and, with the root's stable gutter,
               overflows the page by its width. */
            width: 100%;
            max-width: var(--panel-width);
            background: var(--panel-background);
            /* The first shadow is a strip of the panel's color past
               its right edge: the entering curve overshoots its end by up to
               2% of the width (10px at 32rem) and the strip covers the gap
               that would show the page behind. At rest it lies outside the
               viewport. */
            box-shadow: 1rem 0 0 var(--panel-overshoot-color), var(--panel-shadow);
            /* Closed, the panel takes no box at all. Parked past the right
               edge it would still be layout: when an ancestor becomes its
               containing block (the header translated away on scroll), it
               widens the page, and a phone zooms the whole layout viewport
               out to show it. display switches at the end of the closing
               slide and at once when opening (allow-discrete), so the focus
               can move into the panel in the same frame; @starting-style
               gives the entering panel its off-screen first frame. A browser
               without them shows and hides the drawer at once. */
            display: none;
            flex-direction: column;
            transform: translateX(100%);
            transition: transform var(--transition-exit-duration) var(--hyperion-ease-in), display var(--transition-exit-duration) allow-discrete;
            z-index: 9999;
        }

        :host([open]) [part="panel"] {
            display: flex;
            transform: translateX(0);
            transition: transform var(--transition-duration) var(--hyperion-ease-drawer), display var(--transition-duration) allow-discrete;
        }

        @starting-style {
            :host([open]) [part="panel"] {
                transform: translateX(100%);
            }
        }

        header[part="header"] {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            background: var(--panel-header-background);
            padding-block: 0.5rem;
            padding-inline: 1rem 0.5rem;
            border-block-end: 1px solid rgb(var(--color-subtle));
            flex-shrink: 0;
        }

        [part="title"] {
            margin: 0;
            font-size: 1rem;
            line-height: 1.5rem;
            font-weight: 600;
            color: var(--panel-text-color);
        }

        /* 44px hit areas for every control of the drawer. */
        header[part="header"] button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-inline-size: 2.75rem;
            min-block-size: 2.75rem;
            background: transparent;
            border: none;
            cursor: pointer;
            color: var(--panel-text-color);
            font-size: 1.25rem;
            line-height: 1;
            padding: 0;
            border-radius: 0.25rem;
        }

        header[part="header"] button:hover {
            background: rgba(0, 0, 0, 0.05);
        }

        header[part="header"] button:focus-visible {
            outline: 2px solid var(--panel-focus-ring);
            outline-offset: 2px;
        }

        [data-hyperion-minicart-qty-step] {
            min-inline-size: 2.75rem;
            min-block-size: 2.75rem;
        }

        [part="item-list"] {
            flex: 1 1 auto;
            min-block-size: 0;
            overflow-y: auto;
            overscroll-behavior: contain;
            padding: 0;
        }

        /* The fragment markup uses <ul role="list"> -- browsers still show
           disc bullets on those unless we explicitly strip them inside the
           component's scope. Same for the implicit start padding. */
        [part="item-list"] ul {
            list-style: none;
            margin: 0;
            padding: 0;
        }

        footer[part="footer"] {
            flex-shrink: 0;
            padding-block-end: env(safe-area-inset-bottom, 0px);
            background: var(--panel-background);
        }

        @media (forced-colors: active) {
            [part="trigger"] {
                outline: 1px solid ButtonText;
                outline-offset: -1px;
            }

            [part="panel"] {
                border-inline-start: 1px solid CanvasText;
            }

            header[part="header"] button,
            [data-hyperion-minicart-qty-step],
            [data-hyperion-minicart-remove],
            [data-hyperion-minicart-retry],
            [data-hyperion-minicart-continue] {
                border: 1px solid ButtonText;
            }

            :focus-visible {
                outline: 2px solid Highlight;
                outline-offset: 2px;
            }
        }
    `,W]);const M="hyperion-mini-cart";var I;const St=((I=window.hyperion)==null?void 0:I.define)??((n,t)=>(window.hyperionQueue=window.hyperionQueue||[]).push([n,t]));var _,P;(P=(_=window.hyperion)==null?void 0:_.isClaimed)!=null&&P.call(_,M)||St(M,x);
//# sourceMappingURL=hyperion-mini-cart.CqLWp3Sz.js.map
