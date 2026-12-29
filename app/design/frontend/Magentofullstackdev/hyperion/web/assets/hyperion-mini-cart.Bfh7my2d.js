var H=Object.defineProperty;var j=(i,t,e)=>t in i?H(i,t,{enumerable:!0,configurable:!0,writable:!0,value:e}):i[t]=e;var y=(i,t,e)=>j(i,typeof t!="symbol"?t+"":t,e);import{A as d,E as K,j as V,a as G,i as Y,c as X,d as W,e as k,H as J,r as Z,b as u}from"./entry.B8w2O-vh.js";import{r as tt,m as et,l as rt,s as b,c as it,u as T,d as nt,t as st}from"./header.BfJXItXo.js";import{hasSessionMarker as ot,HEADER_STATE_EVENT as C}from"./page-lifecycle.BkKJIO6-.js";/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const at={CHILD:2},U=i=>(...t)=>({_$litDirective$:i,values:t});let z=class{constructor(t){}get _$AU(){return this._$AM._$AU}_$AT(t,e,r){this._$Ct=t,this._$AM=e,this._$Ci=r}_$AS(t,e){return this.update(t,e)}update(t,e){return this.render(...e)}};/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */class L extends z{constructor(t){if(super(t),this.it=d,t.type!==at.CHILD)throw Error(this.constructor.directiveName+"() can only be used in child bindings")}render(t){if(t===d||t==null)return this._t=void 0,this.it=t;if(t===K)return t;if(typeof t!="string")throw Error(this.constructor.directiveName+"() called with a non-string value");if(t===this.it)return this._t;this.it=t;const e=[t];return e.raw=e,this._t={_$litType$:this.constructor.resultType,strings:e,values:[]}}}L.directiveName="unsafeHTML",L.resultType=1;const A=U(L);/**
 * @license
 * Copyright 2020 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const{I:Nt}=V,lt={},ht=(i,t=lt)=>i._$AH=t;/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const q=U(class extends z{constructor(){super(...arguments),this.key=d}render(i,t){return this.key=i,t}update(i,[t,e]){return t!==this.key&&(ht(i),this.key=t),e}}),v="[data-hyperion-minicart-remove]",w="[data-hyperion-minicart-qty-step]",p="[data-hyperion-minicart-qty]",c="[data-hyperion-minicart-item]",ct="[data-hyperion-minicart-update-url]",ut="[data-hyperion-minicart-footer]",dt="[data-hyperion-minicart-count]",pt="[data-hyperion-minicart-continue]",mt="[data-hyperion-minicart-crosssell]",D="[data-hyperion-notification]",ft="#hyperion-notification, [data-hyperion-notification]",_t="[data-hyperion-minicart-status]",gt=["[data-hyperion-minicart-item-name]",":scope > div:not([role]) > :is(a, span):first-child"],R="#hyperion-cart-items",yt="hyperion-cart",bt=250,vt=15e3,O=["htmx:responseError","htmx:sendError","htmx:timeout"];function S(i){const t=i.getAttribute("step"),e=t===null||t===""?NaN:Number(t),r=Number.isFinite(e)&&e>0,s=t==="any"||r&&!Number.isInteger(e),n=a=>{const h=s?parseFloat(a):parseInt(a,10);return Number.isFinite(h)?Math.round(h*1e4)/1e4:NaN},l=n(i.getAttribute("min")),o=n(i.getAttribute("max"));return{parse:n,step:r?e:1,min:Number.isFinite(l)?l:s?0:1,minExclusive:!Number.isFinite(l)&&s,max:Number.isFinite(o)?o:1/0}}function x(i,t){return Number.isFinite(t)?i.minExclusive?t>i.min:t>=i.min:!1}const F=[["href","data-hyperion-href"],["aria-label","data-hyperion-aria-label"]];function $(i){for(const t of i.children)if(t.tagName==="A"&&t.getAttribute("slot")==="trigger")return t;return null}function N(){for(const i of document.cookie.split(";")){const t=i.trim();if(t.indexOf("form_key=")===0)return t.substring(9)}return""}function g(i){const t=document.createElement("template");return t.innerHTML=i,t}function M(i){const t=document.createElement("template");return t.content.append(...i),t.innerHTML}function wt(i){var l;const e=g(i).content,r=e.querySelector(ut),s=r?M([r]):"",n=((l=e.querySelector(dt))==null?void 0:l.getAttribute("data-hyperion-minicart-count"))??null;return{list:M(Array.from(e.childNodes)),footer:s,count:n}}function St(i){if(typeof i!="string"||!i.includes("data-hyperion-notification"))return"";const t=g(i).content.querySelector(D);return((t==null?void 0:t.textContent)||"").replace(/\s+/g," ").trim()}function xt(i){if(typeof i!="string"||!i.includes("data-hyperion-notification"))return!1;const t=g(i).content.querySelector(D);return(t==null?void 0:t.getAttribute("data-tone"))==="error"&&(t.textContent||"").trim()!==""}function I(i,...t){return i.replace(/%(\d)/g,(e,r)=>t[Number(r)-1]===void 0?e:String(t[Number(r)-1]))}function Lt(i){const t=g(i);return t.content.querySelectorAll(ft).forEach(e=>e.remove()),t.innerHTML}function Et(i){var e;const t=((e=i.composedPath)==null?void 0:e.call(i)[0])??i.target;if(t&&typeof t.closest=="function"&&t.closest("dialog[open]"))return!0;try{return document.querySelector("dialog:modal")!==null}catch{return document.querySelector("dialog[open]")!==null}}let f=null;function kt(){const i=Array.from(document.querySelectorAll('link[rel="stylesheet"][data-hyperion-theme-css]'));if(i.length)return i;const t=document.querySelector('link[rel="stylesheet"][href*="/assets/entry."]');return t?[t]:[]}async function Tt(i){const t=i.href;let e;try{e=new URL(t,document.baseURI).origin===window.location.origin}catch{e=!1}if(e)try{const r=await fetch(t,{credentials:"same-origin"});if(r.ok){const s=new CSSStyleSheet;return s.replaceSync(await r.text()),{sheet:s}}}catch{}return console.warn("[hyperion-mini-cart] the theme stylesheet could not be read, it is linked inside the drawer instead:",t),{href:t}}function Ct(){return f||(f=Promise.all(kt().map(Tt)),f)}class E extends G{constructor(){super(),this.count=0,this.triggerLabel="",this.triggerCountLabel="",this._countText="",this.emptyMessage="",this.closeLabel="",this.fragmentUrl="",this.triggerUrl="",this.removeConfirm="",this.titleLabel="Cart (%1)",this.errorLabel="We could not load your cart.",this.retryLabel="Try again",this.removeLabel="Remove",this.emptyLabel="",this.continueLabel="Continue shopping",this.crosssellLabel="You might also like",this.lineUpdatedLabel="Quantity updated: %1, %2",this.lineRemovedLabel="%1 was removed from your cart.",this._statusFrame=0,this._open=!1,this._loading=!1,this._parts=null,this._error=null,this._notice="",this._stale=!0,this._renderedPending=!1,this._onKeyDown=this._onKeyDown.bind(this),this._onCartChanged=()=>this._markStale(),this._hiddenSinceFetch=!1,this._onVisibility=()=>{document.visibilityState==="hidden"&&(this._hiddenSinceFetch=!0)},this._onHeaderState=()=>{this._hiddenSinceFetch&&this._dropBody(!0)},this._onPageShow=t=>{t.persisted&&this._dropBody(!1)},this._onBeforeSwap=this._onBeforeSwap.bind(this),this._onRequestError=this._onRequestError.bind(this),this._onCartAdded=this._onCartAdded.bind(this),this._onChannelMessage=this._onChannelMessage.bind(this),this._onShadowClick=this._onShadowClick.bind(this),this._onShadowChange=this._onShadowChange.bind(this),this._onIntent=this._onIntent.bind(this),this._onTriggerSlotChange=()=>this._neutralizeTriggerLink(),this._intentOptions={handleEvent:this._onIntent,passive:!0},this._pendingFocus=null,this._qtyLines=new Map}_neutralizeTriggerLink(){const t=$(this);if(!(!t||!t.hasAttribute("href"))){for(const[e,r]of F)t.hasAttribute(e)&&(t.setAttribute(r,t.getAttribute(e)),t.removeAttribute(e));t.setAttribute("role","presentation"),t.setAttribute("tabindex","-1")}}_restoreTriggerLink(){const t=$(this);if(!(!t||!t.hasAttribute("data-hyperion-href"))){for(const[e,r]of F)t.hasAttribute(r)&&(t.setAttribute(e,t.getAttribute(r)),t.removeAttribute(r));t.removeAttribute("role"),t.removeAttribute("tabindex")}}updated(t){var e,r;t.has("_open")&&(this._open?(this.setAttribute("open",""),et((e=this.shadowRoot)==null?void 0:e.querySelector('[part="panel"]')),rt(),b(!0,this)):t.get("_open")===!0&&(this.removeAttribute("open"),it((r=this.shadowRoot)==null?void 0:r.querySelector('[part="panel"]')),T(),b(!1,this))),t.has("_parts")&&this._parts&&(this._renderedPending=!0,this._labelCrosssell()),this._renderedPending&&this._open&&(this._renderedPending=!1,this.dispatchEvent(new CustomEvent("hyperion:rendered",{bubbles:!0,composed:!0,detail:{root:this.shadowRoot}})))}_labelCrosssell(){var e;const t=(e=this.shadowRoot)==null?void 0:e.querySelector(mt);!t||!this.crosssellLabel||t.hasAttribute("aria-label")||t.hasAttribute("aria-labelledby")||t.setAttribute("aria-label",this.crosssellLabel)}_observeBadge(){this._badgeObserver||(this._badgeObserver=new MutationObserver(()=>this._syncCountFromBadge()),this._badgeObserver.observe(this,{childList:!0,subtree:!0,characterData:!0}),this._syncCountFromBadge())}_syncCountFromBadge(t=!0){const e=this.querySelector("#hyperion-mini-cart-count");if(!e)return;const r=(e.textContent||"").trim();this._countText=r;const s=parseFloat(r)||0;s!==this.count&&(this.count=s,t&&this._markStale())}_takeBadgeChanges(){var t;(t=this._badgeObserver)!=null&&t.takeRecords().length&&this._syncCountFromBadge(!1)}_triggerName(){const t=this._countText;if(!t)return this.triggerLabel;const e=this.triggerCountLabel;return e?e.includes("%1")?e.replace("%1",t):`${e} ${t}`:`${this.triggerLabel} ${t}`.trim()}_titleText(){var r;const t=this.titleLabel||this.triggerLabel||"",e=((r=this._parts)==null?void 0:r.count)??(this._countText||"0");return t.includes("%1")?t.replace("%1",e):t}_hasSession(){return this.count>0||ot(document)}_markStale(){this._stale=!0,this._open&&!this._updating&&this._qtyLines.size===0&&this._fetchFragment()}refresh(){this._markStale()}_onIntent(){this._open||this._returningFocus||this._fetching||!this.fragmentUrl||this._parts&&!this._stale||this._hasSession()&&this._fetchFragment()}_onCartAdded(){this._markStale(),this._broadcast(),this.hasAttribute("data-open-after-add")&&!this._open&&(this._parts=null,this._error=null,this.openPanel())}_dropBody(t){this._stale=!0,!(!this._parts&&!this._error)&&(this._parts=null,this._error=null,!(!t||!this._open)&&(this._hasSession()&&(this._loading=!0),queueMicrotask(()=>{this._open?this._fetching||this._markStale():this._fetching||(this._loading=!1)})))}_onBeforeSwap(t){var s;const e=t.detail||{};if(!this._open||((s=e.requestConfig)==null?void 0:s.elt)!==this)return;const r=e.xhr;if(X(r)){e.serverResponse=Lt(r.responseText),e.shouldSwap=!0,e.isError=!1;return}W(e)&&(t.preventDefault(),this._notice=k("errorGeneric")||this._notice)}_onRequestError(t){this._open&&t.target===this&&t.stopPropagation()}_onChannelMessage(t){var e;((e=t==null?void 0:t.data)==null?void 0:e.type)==="changed"&&(this._markStale(),document.dispatchEvent(new CustomEvent("hyperion:header-state-refresh")))}_broadcast(){var t;try{(t=this._channel)==null||t.postMessage({type:"changed"})}catch{}}_onShadowClick(t){var o;const e=t.target.closest(w);if(e){t.preventDefault(),this._stepQty(e);return}if(t.target.closest(pt)){t.preventDefault(),this.close();return}const r=t.target.closest(v);if(!r||(t.preventDefault(),((o=r.closest(c))==null?void 0:o.getAttribute("aria-busy"))==="true"))return;const s=r.getAttribute("data-remove-url");if(!s)return;const n=this.removeConfirm;(n?J.ask(n,{confirmLabel:this.removeLabel||"Remove"}):Promise.resolve(!0)).then(a=>{a&&this._removeItem(s,r)})}_onShadowChange(t){const e=t.target.closest(p);if(!e)return;const r=S(e);this._queueQty(e,r,r.parse(e.value),p)}_stepQty(t){var a;const e=t.closest(c),r=e==null?void 0:e.querySelector(p);if(!r)return;const s=Math.sign(parseInt(t.getAttribute("data-hyperion-minicart-qty-step"),10)||0);if(s===0)return;const n=S(r),l=((a=this._qtyLines.get(this._itemIdOf(r)))==null?void 0:a.pending)??n.parse(r.value),o=Math.round(((Number.isFinite(l)?l:0)+s*n.step)*1e4)/1e4;!x(n,o)||o>n.max||this._queueQty(r,n,o,`${w.slice(0,-1)}="${t.getAttribute("data-hyperion-minicart-qty-step")}"]`)}_itemIdOf(t){var e;return((e=t.closest(c))==null?void 0:e.getAttribute("data-item-id"))||""}_queueQty(t,e,r,s){var h;const n=t.closest(c),l=(h=t.closest(ct))==null?void 0:h.getAttribute("data-hyperion-minicart-update-url"),o=this._itemIdOf(t);let a=this._qtyLines.get(o);if(!n||!l||!o||!x(e,r)){t.value=String(a?a.pending:t.getAttribute("value")||"1");return}a||(a={url:l,pending:r,sent:null,confirmed:e.parse(t.getAttribute("value")),timer:null,name:this._itemNameOf(n),saved:!1},this._qtyLines.set(o,a)),a.pending=r,this._notice="",this._writeStatus(""),this._pendingFocus={itemId:o,selector:s},this._paintQty(n,r),clearTimeout(a.timer),a.timer=setTimeout(()=>{a.timer=null,a.sent===null&&this._flushQty(o)},bt)}_paintQty(t,e){const r=t.querySelector(p);if(!r)return;const s=S(r);r.value=String(e);for(const n of t.querySelectorAll(w)){const l=Math.sign(parseInt(n.getAttribute("data-hyperion-minicart-qty-step"),10)||0),o=Math.round((e+l*s.step)*1e4)/1e4;n.disabled=!x(s,o)||o>s.max}}_itemOf(t){var e;return((e=this.shadowRoot)==null?void 0:e.querySelector(`${c}[data-item-id="${t}"]`))||null}_flushQty(t){var n;const e=this._qtyLines.get(t);if(!e||e.sent!==null||e.timer!==null)return;if(e.pending===e.confirmed){e.saved&&this._writeStatus(I(this.lineUpdatedLabel,e.name,e.confirmed)),this._settleQty(t);return}const r={update_cart_action:"update_qty",[`cart[${t}][qty]`]:e.pending},s=window.htmx;if(!s||typeof s.ajax!="function"){this._qtyLines.delete(t),this._post(e.url,r,[]);return}e.sent=e.pending,(n=this._itemOf(t))==null||n.setAttribute("aria-busy","true"),this._ajax(e.url,r).then(({ok:l,warned:o})=>{if(this._qtyLines.get(t)===e){if(!l){this._refuseQty(t,e);return}e.confirmed=e.sent,e.sent=null,e.saved=!o,this._broadcast(),this._flushQty(t)}})}_refuseQty(t,e){clearTimeout(e.timer),this._qtyLines.delete(t);const r=this._itemOf(t);r==null||r.removeAttribute("aria-busy"),r&&Number.isFinite(e.confirmed)&&this._paintQty(r,e.confirmed),this._stale=!0,this._qtyLines.size===0&&this._markStale()}_settleQty(t){var e;this._qtyLines.delete(t),(e=this._itemOf(t))==null||e.removeAttribute("aria-busy"),this._qtyLines.size===0&&this._markStale()}_repaintPendingQty(){for(const[t,e]of this._qtyLines){const r=this._itemOf(t);r&&this._paintQty(r,e.pending)}}_removeItem(t,e){var l,o;const r=this._itemIdOf(e);clearTimeout((l=this._qtyLines.get(r))==null?void 0:l.timer),this._qtyLines.delete(r);const s=Array.from(((o=this.shadowRoot)==null?void 0:o.querySelectorAll(v))??[]);this._pendingFocus={removeIndex:Math.max(0,s.indexOf(e))},this._notice="",this._writeStatus("");const n=this._itemNameOf(e.closest(c));this._post(t,{},[e],I(this.lineRemovedLabel,n))}_itemNameOf(t){if(!t)return"";for(const e of gt){let r=null;try{r=t.querySelector(e)}catch{}const s=((r==null?void 0:r.textContent)||"").replace(/\s+/g," ").trim();if(s)return s}return""}_writeStatus(t){var r;const e=(r=this.shadowRoot)==null?void 0:r.querySelector(_t);e&&(this._statusFrame&&cancelAnimationFrame(this._statusFrame),this._statusFrame=0,e.textContent="",t&&(this._statusFrame=requestAnimationFrame(()=>{this._statusFrame=0,this._open&&(e.textContent=t)})))}_ajax(t,e){const r=window.htmx,s=document.querySelector(R);let n=null;const l=a=>{var h;n||(n=((h=a==null?void 0:a.detail)==null?void 0:h.xhr)??null)};this.addEventListener("htmx:beforeSend",l);let o;try{o=r.ajax("POST",t,{source:this,target:s?R:this,swap:s?"outerHTML":"none",values:{...e,form_key:N()}})}catch(a){o=Promise.reject(a)}finally{this.removeEventListener("htmx:beforeSend",l)}return Promise.resolve(o).then(()=>{const a=n?Number(n.status):200,h=a>=200&&a<300;return h||(this._notice=St(n==null?void 0:n.responseText)||(this._open?Z({xhr:n}):"")||this._notice),{ok:h,warned:h&&xt(n==null?void 0:n.responseText)}},()=>(this._open&&(this._notice=k("errorNetwork")||this._notice),{ok:!1,warned:!1}))}_post(t,e,r,s=""){const n=window.htmx;if(!n||typeof n.ajax!="function"){const o=document.createElement("form");o.method="post",o.action=t;for(const[a,h]of Object.entries({...e,form_key:N()})){const m=document.createElement("input");m.type="hidden",m.name=a,m.value=String(h),o.appendChild(m)}document.body.appendChild(o),o.submit();return}const l=r.map(o=>o.closest(c)).filter(Boolean);l.forEach(o=>o.setAttribute("aria-busy","true")),this._updating=!0,this._ajax(t,e).then(({ok:o,warned:a})=>{l.forEach(h=>h.removeAttribute("aria-busy")),this._updating=!1,o&&this._broadcast(),o&&!a&&s&&this._writeStatus(s),this._markStale()})}_restorePendingFocus(){var o,a;const t=this._pendingFocus;if(!t)return;this._pendingFocus=null;const e=this.shadowRoot;if(!e)return;const r=e.querySelector('[part="close"]');if(t.retry){(o=e.querySelector("[data-hyperion-minicart-retry]")||r)==null||o.focus();return}if(t.removeIndex!==void 0){const h=Array.from(e.querySelectorAll(v));(a=h[t.removeIndex]||h[t.removeIndex-1]||r)==null||a.focus();return}const s=e.querySelector(`${c}[data-item-id="${t.itemId}"]`);if(!s)return;const n=s.querySelector(t.selector),l=n&&!n.disabled?n:s.querySelector(p);l==null||l.focus()}_fetchFragment(){return this.fragmentUrl?this._fetching?(this._refetchQueued=!0,this._fetching):(this._takeBadgeChanges(),this._hasSession()?(this._fetching=this._fetchFragmentOnce().finally(()=>(this._fetching=null,this._refetchQueued?(this._refetchQueued=!1,this._fetchFragment()):this.updateComplete.then(()=>{this._repaintPendingQty(),this._restorePendingFocus()}))),this._fetching):(this._parts=null,this._error=null,this._stale=!1,this._loading=!1,Promise.resolve())):(this._loading=!1,Promise.resolve())}async _fetchFragmentOnce(){this._loading=!0,this._hiddenSinceFetch=!1;const t=typeof AbortController=="function"?new AbortController:null,e=t?setTimeout(()=>t.abort(),vt):0;try{const r=await fetch(this.fragmentUrl,{credentials:"same-origin",headers:{Accept:"text/html, */*;q=0.8","HX-Request":"true"},signal:t==null?void 0:t.signal});if(!r.ok){this._fail(r.status);return}this._parts=wt(await r.text()),this._stale=!1,this._error=null}catch{this._fail(0)}finally{clearTimeout(e),this._loading=!1}}_fail(t){this._error={status:t},this.dispatchEvent(new CustomEvent("hyperion-mini-cart-error",{bubbles:!0,composed:!0,detail:{status:t}}))}_retry(){this._pendingFocus={retry:!0},this._stale=!0,this._fetchFragment()}async openPanel(t){t&&t.preventDefault(),nt(),this._open=!0;const e=this._adoptSharedTailwind();Promise.resolve(e).then(()=>requestAnimationFrame(()=>{var s,n;const r=this.shadowRoot;!this._open||!r||!this.isConnected||(s=r.querySelector('[part="panel"]'))!=null&&s.contains(r.activeElement)||(n=r.querySelector('[part="close"]'))==null||n.focus()})),this.fragmentUrl&&(this._fetching&&await this._fetching,(!this._parts||this._stale)&&await this._fetchFragment()),await e}close(){var t,e;this._open=!1,this._notice="",this._writeStatus(""),this._returningFocus=!0;try{(e=(t=this.shadowRoot)==null?void 0:t.querySelector('[part="trigger"]'))==null||e.focus({preventScroll:!0})}finally{this._returningFocus=!1}}_onKeyDown(t){var e;if(this._open){if(t.key==="Escape"){if(Et(t))return;this.close();return}if(t.key==="Tab"&&t.currentTarget===this){const r=(e=this.shadowRoot)==null?void 0:e.querySelector('[part="panel"]');r&&st(t,r)}}}connectedCallback(){super.connectedCallback(),this._adoptSharedTailwind(),this._neutralizeTriggerLink(),this.addEventListener("keydown",this._onKeyDown),document.addEventListener("keydown",this._onKeyDown),document.addEventListener("hyperion:cart-changed",this._onCartChanged),document.addEventListener("hyperion:cart-added",this._onCartAdded),document.addEventListener(C,this._onHeaderState),document.addEventListener("visibilitychange",this._onVisibility),window.addEventListener("pageshow",this._onPageShow),document.addEventListener("htmx:beforeSwap",this._onBeforeSwap,!0);for(const t of O)this.addEventListener(t,this._onRequestError);if(typeof BroadcastChannel=="function"&&!this._channel)try{this._channel=new BroadcastChannel(yt),this._channel.addEventListener("message",this._onChannelMessage)}catch{this._channel=null}this._observeBadge(),this.updateComplete.then(()=>{var t,e;(t=this.shadowRoot)==null||t.addEventListener("click",this._onShadowClick),(e=this.shadowRoot)==null||e.addEventListener("change",this._onShadowChange)})}async _adoptSharedTailwind(){if(!(!this.shadowRoot||this._tailwindAdopted))return this._adopting?this._adopting:(this._adopting=(async()=>{const t=await Ct(),e=this.shadowRoot;if(!e||this._tailwindAdopted)return;const r=e.adoptedStyleSheets||[],s=t.map(n=>n.sheet).filter(n=>n&&!r.includes(n));s.length&&(e.adoptedStyleSheets=[...r,...s]);for(const n of t){if(!n.href||Array.from(e.querySelectorAll("link[data-hyperion-theme-copy]")).some(a=>a.getAttribute("href")===n.href))continue;const o=document.createElement("link");o.rel="stylesheet",o.href=n.href,o.setAttribute("data-hyperion-theme-copy",""),e.appendChild(o)}this._tailwindAdopted=t.length>0})().finally(()=>{this._adopting=null}),this._adopting)}disconnectedCallback(){var t,e;super.disconnectedCallback(),this.removeEventListener("keydown",this._onKeyDown),document.removeEventListener("keydown",this._onKeyDown),document.removeEventListener("hyperion:cart-changed",this._onCartChanged),document.removeEventListener("hyperion:cart-added",this._onCartAdded),document.removeEventListener(C,this._onHeaderState),document.removeEventListener("visibilitychange",this._onVisibility),window.removeEventListener("pageshow",this._onPageShow),document.removeEventListener("htmx:beforeSwap",this._onBeforeSwap,!0);for(const r of O)this.removeEventListener(r,this._onRequestError);this._channel&&(this._channel.removeEventListener("message",this._onChannelMessage),this._channel.close(),this._channel=null),(t=this.shadowRoot)==null||t.removeEventListener("click",this._onShadowClick),(e=this.shadowRoot)==null||e.removeEventListener("change",this._onShadowChange);for(const r of this._qtyLines.values())clearTimeout(r.timer);this._qtyLines.clear(),this._statusFrame&&cancelAnimationFrame(this._statusFrame),this._statusFrame=0,this._badgeObserver&&(this._badgeObserver.disconnect(),this._badgeObserver=null),this._open&&(T(),b(!1,this)),this._restoreTriggerLink()}_renderError(){return u`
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
                    ${this.triggerUrl&&this.triggerLabel?u`
                        <a href="${this.triggerUrl}"
                           class="inline-flex min-h-11 items-center font-medium text-error-strong underline underline-offset-2
                                  focus:outline-none focus:ring-2 focus:ring-primary rounded">
                            ${this.triggerLabel}
                        </a>`:d}
                </div>
            </div>`}_renderNotice(){return u`
            <p role="alert" part="notice" data-hyperion-minicart-notice
               class="m-4 mb-0 rounded border border-error/40 bg-error/10 px-3 py-2 text-sm font-medium text-error-strong">
                ${this._notice}
            </p>`}_renderEmpty(){return u`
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
            </div>`}_renderBody(){const t=this._notice?this._renderNotice():d,e=this._error?this._renderError():d;return this._parts?u`${t}${e}${q(this._parts,A(this._parts.list))}`:this._error?e:this._loading?u`<slot name="loading"></slot>`:this._renderEmpty()}render(){var t;return u`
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
                <p part="status" role="status" data-hyperion-minicart-status></p>
                <div part="item-list" data-hyperion-minicart-list>
                    ${this._renderBody()}
                </div>
                <footer part="footer">
                    ${(t=this._parts)!=null&&t.footer?q(this._parts,A(this._parts.footer)):d}
                    <slot name="footer"></slot>
                </footer>
            </aside>
        `}}y(E,"properties",{count:{type:Number,reflect:!0},triggerLabel:{type:String,attribute:"trigger-label"},triggerCountLabel:{type:String,attribute:"trigger-count-label"},emptyMessage:{type:String,attribute:"empty-message"},closeLabel:{type:String,attribute:"close-label"},fragmentUrl:{type:String,attribute:"fragment-url"},triggerUrl:{type:String,attribute:"trigger-url"},removeConfirm:{type:String,attribute:"remove-confirm"},titleLabel:{type:String,attribute:"title-label"},errorLabel:{type:String,attribute:"error-label"},retryLabel:{type:String,attribute:"retry-label"},removeLabel:{type:String,attribute:"remove-label"},emptyLabel:{type:String,attribute:"empty-label"},continueLabel:{type:String,attribute:"continue-label"},crosssellLabel:{type:String,attribute:"crosssell-label"},lineUpdatedLabel:{type:String,attribute:"line-updated-label"},lineRemovedLabel:{type:String,attribute:"line-removed-label"},_countText:{state:!0},_open:{state:!0},_loading:{state:!0},_parts:{state:!0},_error:{state:!0},_notice:{state:!0}}),y(E,"styles",[Y`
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
               gives the entering panel its off-screen first frame, and only
               while it enters (lib/entering-panel.js). A browser without
               them shows and hides the drawer at once. */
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
            :host([open]) [part="panel"][data-entering] {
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

        /* Visually hidden, still read by assistive technology. */
        [part="status"] {
            position: absolute;
            inline-size: 1px;
            block-size: 1px;
            margin: -1px;
            padding: 0;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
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
    `,tt]);const P="hyperion-mini-cart";var B;const At=((B=window.hyperion)==null?void 0:B.define)??((i,t)=>(window.hyperionQueue=window.hyperionQueue||[]).push([i,t]));var _,Q;(Q=(_=window.hyperion)==null?void 0:_.isClaimed)!=null&&Q.call(_,P)||At(P,E);
//# sourceMappingURL=hyperion-mini-cart.Bfh7my2d.js.map
