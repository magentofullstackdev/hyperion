var D=Object.defineProperty;var H=(r,t,e)=>t in r?D(r,t,{enumerable:!0,configurable:!0,writable:!0,value:e}):r[t]=e;var y=(r,t,e)=>H(r,typeof t!="symbol"?t+"":t,e);import{A as d,E as j,j as K,a as V,i as G,c as Y,d as X,e as E,H as W,r as J,b as c}from"./entry.CKYhXnaI.js";import{r as Z,l as tt,s as b,u as k,d as et,t as it}from"./header.DZzejRd3.js";import{hasSessionMarker as rt,HEADER_STATE_EVENT as T}from"./page-lifecycle.Bf7nAej9.js";/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const nt={CHILD:2},B=r=>(...t)=>({_$litDirective$:r,values:t});let U=class{constructor(t){}get _$AU(){return this._$AM._$AU}_$AT(t,e,i){this._$Ct=t,this._$AM=e,this._$Ci=i}_$AS(t,e){return this.update(t,e)}update(t,e){return this.render(...e)}};/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */class x extends U{constructor(t){if(super(t),this.it=d,t.type!==nt.CHILD)throw Error(this.constructor.directiveName+"() can only be used in child bindings")}render(t){if(t===d||t==null)return this._t=void 0,this.it=t;if(t===j)return t;if(typeof t!="string")throw Error(this.constructor.directiveName+"() called with a non-string value");if(t===this.it)return this._t;this.it=t;const e=[t];return e.raw=e,this._t={_$litType$:this.constructor.resultType,strings:e,values:[]}}}x.directiveName="unsafeHTML",x.resultType=1;const C=B(x);/**
 * @license
 * Copyright 2020 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const{I:Ot}=K,st={},ot=(r,t=st)=>r._$AH=t;/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const A=B(class extends U{constructor(){super(...arguments),this.key=d}render(r,t){return this.key=r,t}update(r,[t,e]){return t!==this.key&&(ot(r),this.key=t),e}}),m="[data-hyperion-minicart-remove]",v="[data-hyperion-minicart-qty-step]",p="[data-hyperion-minicart-qty]",u="[data-hyperion-minicart-item]",at="[data-hyperion-minicart-update-url]",lt="[data-hyperion-minicart-footer]",ht="[data-hyperion-minicart-count]",ct="[data-hyperion-minicart-continue]",dt="[data-hyperion-minicart-crosssell]",z="[data-hyperion-notification]",ut="#hyperion-notification, [data-hyperion-notification]",pt="[data-hyperion-minicart-status]",mt=["[data-hyperion-minicart-item-name]",":scope > div:not([role]) > :is(a, span):first-child"],q="#hyperion-cart-items",ft="hyperion-cart",_t=250,gt=15e3,R=["htmx:responseError","htmx:sendError","htmx:timeout"];function w(r){const t=r.getAttribute("step"),e=t===null||t===""?NaN:Number(t),i=Number.isFinite(e)&&e>0,s=t==="any"||i&&!Number.isInteger(e),n=l=>{const h=s?parseFloat(l):parseInt(l,10);return Number.isFinite(h)?Math.round(h*1e4)/1e4:NaN},o=n(r.getAttribute("min")),a=n(r.getAttribute("max"));return{parse:n,step:i?e:1,min:Number.isFinite(o)?o:s?0:1,minExclusive:!Number.isFinite(o)&&s,max:Number.isFinite(a)?a:1/0}}function S(r,t){return Number.isFinite(t)?r.minExclusive?t>r.min:t>=r.min:!1}const O=[["href","data-hyperion-href"],["aria-label","data-hyperion-aria-label"]];function $(r){for(const t of r.children)if(t.tagName==="A"&&t.getAttribute("slot")==="trigger")return t;return null}function F(){for(const r of document.cookie.split(";")){const t=r.trim();if(t.indexOf("form_key=")===0)return t.substring(9)}return""}function g(r){const t=document.createElement("template");return t.innerHTML=r,t}function N(r){const t=document.createElement("template");return t.content.append(...r),t.innerHTML}function yt(r){var o;const e=g(r).content,i=e.querySelector(lt),s=i?N([i]):"",n=((o=e.querySelector(ht))==null?void 0:o.getAttribute("data-hyperion-minicart-count"))??null;return{list:N(Array.from(e.childNodes)),footer:s,count:n}}function bt(r){if(typeof r!="string"||!r.includes("data-hyperion-notification"))return"";const t=g(r).content.querySelector(z);return((t==null?void 0:t.textContent)||"").replace(/\s+/g," ").trim()}function vt(r){if(typeof r!="string"||!r.includes("data-hyperion-notification"))return!1;const t=g(r).content.querySelector(z);return(t==null?void 0:t.getAttribute("data-tone"))==="error"&&(t.textContent||"").trim()!==""}function M(r,...t){return r.replace(/%(\d)/g,(e,i)=>t[Number(i)-1]===void 0?e:String(t[Number(i)-1]))}function wt(r){const t=g(r);return t.content.querySelectorAll(ut).forEach(e=>e.remove()),t.innerHTML}function St(r){var e;const t=((e=r.composedPath)==null?void 0:e.call(r)[0])??r.target;if(t&&typeof t.closest=="function"&&t.closest("dialog[open]"))return!0;try{return document.querySelector("dialog:modal")!==null}catch{return document.querySelector("dialog[open]")!==null}}let f=null;function xt(){const r=Array.from(document.querySelectorAll('link[rel="stylesheet"][data-hyperion-theme-css]'));if(r.length)return r;const t=document.querySelector('link[rel="stylesheet"][href*="/assets/entry."]');return t?[t]:[]}async function Lt(r){const t=r.href;let e;try{e=new URL(t,document.baseURI).origin===window.location.origin}catch{e=!1}if(e)try{const i=await fetch(t,{credentials:"same-origin"});if(i.ok){const s=new CSSStyleSheet;return s.replaceSync(await i.text()),{sheet:s}}}catch{}return console.warn("[hyperion-mini-cart] the theme stylesheet could not be read, it is linked inside the drawer instead:",t),{href:t}}function Et(){return f||(f=Promise.all(xt().map(Lt)),f)}class L extends V{constructor(){super(),this.count=0,this.triggerLabel="",this.triggerCountLabel="",this._countText="",this.emptyMessage="",this.closeLabel="",this.fragmentUrl="",this.triggerUrl="",this.removeConfirm="",this.titleLabel="Cart (%1)",this.errorLabel="We could not load your cart.",this.retryLabel="Try again",this.removeLabel="Remove",this.emptyLabel="",this.continueLabel="Continue shopping",this.crosssellLabel="You might also like",this.lineUpdatedLabel="Quantity updated: %1, %2",this.lineRemovedLabel="%1 was removed from your cart.",this._statusFrame=0,this._open=!1,this._loading=!1,this._parts=null,this._error=null,this._notice="",this._stale=!0,this._renderedPending=!1,this._onKeyDown=this._onKeyDown.bind(this),this._onCartChanged=()=>this._markStale(),this._hiddenSinceFetch=!1,this._onVisibility=()=>{document.visibilityState==="hidden"&&(this._hiddenSinceFetch=!0)},this._onHeaderState=()=>{this._hiddenSinceFetch&&this._dropBody(!0)},this._onPageShow=t=>{t.persisted&&this._dropBody(!1)},this._onBeforeSwap=this._onBeforeSwap.bind(this),this._onRequestError=this._onRequestError.bind(this),this._onCartAdded=this._onCartAdded.bind(this),this._onChannelMessage=this._onChannelMessage.bind(this),this._onShadowClick=this._onShadowClick.bind(this),this._onShadowChange=this._onShadowChange.bind(this),this._onIntent=this._onIntent.bind(this),this._onTriggerSlotChange=()=>this._neutralizeTriggerLink(),this._intentOptions={handleEvent:this._onIntent,passive:!0},this._pendingFocus=null,this._qtyLines=new Map}_neutralizeTriggerLink(){const t=$(this);if(!(!t||!t.hasAttribute("href"))){for(const[e,i]of O)t.hasAttribute(e)&&(t.setAttribute(i,t.getAttribute(e)),t.removeAttribute(e));t.setAttribute("role","presentation"),t.setAttribute("tabindex","-1")}}_restoreTriggerLink(){const t=$(this);if(!(!t||!t.hasAttribute("data-hyperion-href"))){for(const[e,i]of O)t.hasAttribute(i)&&(t.setAttribute(e,t.getAttribute(i)),t.removeAttribute(i));t.removeAttribute("role"),t.removeAttribute("tabindex")}}updated(t){t.has("_open")&&(this._open?(this.setAttribute("open",""),tt(),b(!0,this)):t.get("_open")===!0&&(this.removeAttribute("open"),k(),b(!1,this))),t.has("_parts")&&this._parts&&(this._renderedPending=!0,this._labelCrosssell()),this._renderedPending&&this._open&&(this._renderedPending=!1,this.dispatchEvent(new CustomEvent("hyperion:rendered",{bubbles:!0,composed:!0,detail:{root:this.shadowRoot}})))}_labelCrosssell(){var e;const t=(e=this.shadowRoot)==null?void 0:e.querySelector(dt);!t||!this.crosssellLabel||t.hasAttribute("aria-label")||t.hasAttribute("aria-labelledby")||t.setAttribute("aria-label",this.crosssellLabel)}_observeBadge(){this._badgeObserver||(this._badgeObserver=new MutationObserver(()=>this._syncCountFromBadge()),this._badgeObserver.observe(this,{childList:!0,subtree:!0,characterData:!0}),this._syncCountFromBadge())}_syncCountFromBadge(t=!0){const e=this.querySelector("#hyperion-mini-cart-count");if(!e)return;const i=(e.textContent||"").trim();this._countText=i;const s=parseInt(i,10)||0;s!==this.count&&(this.count=s,t&&this._markStale())}_takeBadgeChanges(){var t;(t=this._badgeObserver)!=null&&t.takeRecords().length&&this._syncCountFromBadge(!1)}_triggerName(){const t=this._countText;if(!t)return this.triggerLabel;const e=this.triggerCountLabel;return e?e.includes("%1")?e.replace("%1",t):`${e} ${t}`:`${this.triggerLabel} ${t}`.trim()}_titleText(){var i;const t=this.titleLabel||this.triggerLabel||"",e=((i=this._parts)==null?void 0:i.count)??(this._countText||"0");return t.includes("%1")?t.replace("%1",e):t}_hasSession(){return this.count>0||rt(document)}_markStale(){this._stale=!0,this._open&&!this._updating&&this._qtyLines.size===0&&this._fetchFragment()}refresh(){this._markStale()}_onIntent(){this._open||this._returningFocus||this._fetching||!this.fragmentUrl||this._parts&&!this._stale||this._hasSession()&&this._fetchFragment()}_onCartAdded(){this._markStale(),this._broadcast(),this.hasAttribute("data-open-after-add")&&!this._open&&(this._parts=null,this._error=null,this.openPanel())}_dropBody(t){this._stale=!0,!(!this._parts&&!this._error)&&(this._parts=null,this._error=null,!(!t||!this._open)&&(this._hasSession()&&(this._loading=!0),queueMicrotask(()=>{this._open?this._fetching||this._markStale():this._fetching||(this._loading=!1)})))}_onBeforeSwap(t){var s;const e=t.detail||{};if(!this._open||((s=e.requestConfig)==null?void 0:s.elt)!==this)return;const i=e.xhr;if(Y(i)){e.serverResponse=wt(i.responseText),e.shouldSwap=!0,e.isError=!1;return}X(e)&&(t.preventDefault(),this._notice=E("errorGeneric")||this._notice)}_onRequestError(t){this._open&&t.target===this&&t.stopPropagation()}_onChannelMessage(t){var e;((e=t==null?void 0:t.data)==null?void 0:e.type)==="changed"&&(this._markStale(),document.dispatchEvent(new CustomEvent("hyperion:header-state-refresh")))}_broadcast(){var t;try{(t=this._channel)==null||t.postMessage({type:"changed"})}catch{}}_onShadowClick(t){const e=t.target.closest(v);if(e){t.preventDefault(),this._stepQty(e);return}if(t.target.closest(ct)){t.preventDefault(),this.close();return}const i=t.target.closest(m);if(!i)return;t.preventDefault();const s=i.getAttribute("data-remove-url");if(!s)return;const n=this.removeConfirm;(n?W.ask(n,{confirmLabel:this.removeLabel||"Remove"}):Promise.resolve(!0)).then(a=>{a&&this._removeItem(s,i)})}_onShadowChange(t){const e=t.target.closest(p);if(!e)return;const i=w(e);this._queueQty(e,i,i.parse(e.value),p)}_stepQty(t){var l;const e=t.closest(u),i=e==null?void 0:e.querySelector(p);if(!i)return;const s=Math.sign(parseInt(t.getAttribute("data-hyperion-minicart-qty-step"),10)||0);if(s===0)return;const n=w(i),o=((l=this._qtyLines.get(this._itemIdOf(i)))==null?void 0:l.pending)??n.parse(i.value),a=Math.round(((Number.isFinite(o)?o:0)+s*n.step)*1e4)/1e4;!S(n,a)||a>n.max||this._queueQty(i,n,a,`${v.slice(0,-1)}="${t.getAttribute("data-hyperion-minicart-qty-step")}"]`)}_itemIdOf(t){var e;return((e=t.closest(u))==null?void 0:e.getAttribute("data-item-id"))||""}_queueQty(t,e,i,s){var h;const n=t.closest(u),o=(h=t.closest(at))==null?void 0:h.getAttribute("data-hyperion-minicart-update-url"),a=this._itemIdOf(t);let l=this._qtyLines.get(a);if(!n||!o||!a||!S(e,i)){t.value=String(l?l.pending:t.getAttribute("value")||"1");return}l||(l={url:o,pending:i,sent:null,confirmed:e.parse(t.getAttribute("value")),timer:null,name:this._itemNameOf(n),saved:!1},this._qtyLines.set(a,l)),l.pending=i,this._notice="",this._writeStatus(""),this._pendingFocus={itemId:a,selector:s},this._paintQty(n,i),clearTimeout(l.timer),l.timer=setTimeout(()=>{l.timer=null,l.sent===null&&this._flushQty(a)},_t)}_paintQty(t,e){const i=t.querySelector(p);if(!i)return;const s=w(i);i.value=String(e);for(const n of t.querySelectorAll(v)){const o=Math.sign(parseInt(n.getAttribute("data-hyperion-minicart-qty-step"),10)||0),a=Math.round((e+o*s.step)*1e4)/1e4;n.disabled=!S(s,a)||a>s.max}}_itemOf(t){var e;return((e=this.shadowRoot)==null?void 0:e.querySelector(`${u}[data-item-id="${t}"]`))||null}_flushQty(t){var o;const e=this._qtyLines.get(t);if(!e||e.sent!==null||e.timer!==null)return;if(e.pending===e.confirmed){e.saved&&this._writeStatus(M(this.lineUpdatedLabel,e.name,e.confirmed)),this._settleQty(t);return}const i={update_cart_action:"update_qty",[`cart[${t}][qty]`]:e.pending},s=window.htmx;if(!s||typeof s.ajax!="function"){this._qtyLines.delete(t),this._post(e.url,i,[]);return}e.sent=e.pending;const n=(o=this._itemOf(t))==null?void 0:o.querySelector(m);n&&(n.disabled=!0),this._ajax(e.url,i).then(({ok:a,warned:l})=>{if(this._qtyLines.get(t)===e){if(!a){this._refuseQty(t,e);return}e.confirmed=e.sent,e.sent=null,e.saved=!l,this._broadcast(),this._flushQty(t)}})}_refuseQty(t,e){clearTimeout(e.timer),this._qtyLines.delete(t);const i=this._itemOf(t);i&&Number.isFinite(e.confirmed)&&this._paintQty(i,e.confirmed),this._stale=!0,this._qtyLines.size===0&&this._markStale()}_settleQty(t){this._qtyLines.delete(t),this._qtyLines.size===0&&this._markStale()}_repaintPendingQty(){for(const[t,e]of this._qtyLines){const i=this._itemOf(t);i&&this._paintQty(i,e.pending)}}_removeItem(t,e){var o,a;const i=this._itemIdOf(e);clearTimeout((o=this._qtyLines.get(i))==null?void 0:o.timer),this._qtyLines.delete(i);const s=Array.from(((a=this.shadowRoot)==null?void 0:a.querySelectorAll(m))??[]);this._pendingFocus={removeIndex:Math.max(0,s.indexOf(e))},this._notice="",this._writeStatus("");const n=this._itemNameOf(e.closest(u));this._post(t,{},[e],M(this.lineRemovedLabel,n))}_itemNameOf(t){if(!t)return"";for(const e of mt){let i=null;try{i=t.querySelector(e)}catch{}const s=((i==null?void 0:i.textContent)||"").replace(/\s+/g," ").trim();if(s)return s}return""}_writeStatus(t){var i;const e=(i=this.shadowRoot)==null?void 0:i.querySelector(pt);e&&(this._statusFrame&&cancelAnimationFrame(this._statusFrame),this._statusFrame=0,e.textContent="",t&&(this._statusFrame=requestAnimationFrame(()=>{this._statusFrame=0,this._open&&(e.textContent=t)})))}_ajax(t,e){const i=window.htmx,s=document.querySelector(q);let n=null;const o=l=>{var h;n||(n=((h=l==null?void 0:l.detail)==null?void 0:h.xhr)??null)};this.addEventListener("htmx:beforeSend",o);let a;try{a=i.ajax("POST",t,{source:this,target:s?q:this,swap:s?"outerHTML":"none",values:{...e,form_key:F()}})}catch(l){a=Promise.reject(l)}finally{this.removeEventListener("htmx:beforeSend",o)}return Promise.resolve(a).then(()=>{const l=n?Number(n.status):200,h=l>=200&&l<300;return h||(this._notice=bt(n==null?void 0:n.responseText)||(this._open?J({xhr:n}):"")||this._notice),{ok:h,warned:h&&vt(n==null?void 0:n.responseText)}},()=>(this._open&&(this._notice=E("errorNetwork")||this._notice),{ok:!1,warned:!1}))}_post(t,e,i,s=""){const n=window.htmx;if(!n||typeof n.ajax!="function"){const o=document.createElement("form");o.method="post",o.action=t;for(const[a,l]of Object.entries({...e,form_key:F()})){const h=document.createElement("input");h.type="hidden",h.name=a,h.value=String(l),o.appendChild(h)}document.body.appendChild(o),o.submit();return}i.forEach(o=>{o.disabled=!0}),this._updating=!0,this._ajax(t,e).then(({ok:o,warned:a})=>{i.forEach(l=>{l.disabled=!1}),this._updating=!1,o&&this._broadcast(),o&&!a&&s&&this._writeStatus(s),this._markStale()})}_restorePendingFocus(){var a,l;const t=this._pendingFocus;if(!t)return;this._pendingFocus=null;const e=this.shadowRoot;if(!e)return;const i=e.querySelector('[part="close"]');if(t.retry){(a=e.querySelector("[data-hyperion-minicart-retry]")||i)==null||a.focus();return}if(t.removeIndex!==void 0){const h=Array.from(e.querySelectorAll(m));(l=h[t.removeIndex]||h[t.removeIndex-1]||i)==null||l.focus();return}const s=e.querySelector(`${u}[data-item-id="${t.itemId}"]`);if(!s)return;const n=s.querySelector(t.selector),o=n&&!n.disabled?n:s.querySelector(p);o==null||o.focus()}_fetchFragment(){return this.fragmentUrl?this._fetching?(this._refetchQueued=!0,this._fetching):(this._takeBadgeChanges(),this._hasSession()?(this._fetching=this._fetchFragmentOnce().finally(()=>(this._fetching=null,this._refetchQueued?(this._refetchQueued=!1,this._fetchFragment()):this.updateComplete.then(()=>{this._repaintPendingQty(),this._restorePendingFocus()}))),this._fetching):(this._parts=null,this._error=null,this._stale=!1,this._loading=!1,Promise.resolve())):(this._loading=!1,Promise.resolve())}async _fetchFragmentOnce(){this._loading=!0,this._hiddenSinceFetch=!1;const t=typeof AbortController=="function"?new AbortController:null,e=t?setTimeout(()=>t.abort(),gt):0;try{const i=await fetch(this.fragmentUrl,{credentials:"same-origin",headers:{Accept:"text/html, */*;q=0.8","HX-Request":"true"},signal:t==null?void 0:t.signal});if(!i.ok){this._fail(i.status);return}this._parts=yt(await i.text()),this._stale=!1,this._error=null}catch{this._fail(0)}finally{clearTimeout(e),this._loading=!1}}_fail(t){this._error={status:t},this.dispatchEvent(new CustomEvent("hyperion-mini-cart-error",{bubbles:!0,composed:!0,detail:{status:t}}))}_retry(){this._pendingFocus={retry:!0},this._stale=!0,this._fetchFragment()}async openPanel(t){t&&t.preventDefault(),et(),this._open=!0;const e=this._adoptSharedTailwind();Promise.resolve(e).then(()=>requestAnimationFrame(()=>{var s,n;const i=this.shadowRoot;!this._open||!i||!this.isConnected||(s=i.querySelector('[part="panel"]'))!=null&&s.contains(i.activeElement)||(n=i.querySelector('[part="close"]'))==null||n.focus()})),this.fragmentUrl&&(this._fetching&&await this._fetching,(!this._parts||this._stale)&&await this._fetchFragment()),await e}close(){var t,e;this._open=!1,this._notice="",this._writeStatus(""),this._returningFocus=!0;try{(e=(t=this.shadowRoot)==null?void 0:t.querySelector('[part="trigger"]'))==null||e.focus({preventScroll:!0})}finally{this._returningFocus=!1}}_onKeyDown(t){var e;if(this._open){if(t.key==="Escape"){if(St(t))return;this.close();return}if(t.key==="Tab"&&t.currentTarget===this){const i=(e=this.shadowRoot)==null?void 0:e.querySelector('[part="panel"]');i&&it(t,i)}}}connectedCallback(){super.connectedCallback(),this._adoptSharedTailwind(),this._neutralizeTriggerLink(),this.addEventListener("keydown",this._onKeyDown),document.addEventListener("keydown",this._onKeyDown),document.addEventListener("hyperion:cart-changed",this._onCartChanged),document.addEventListener("hyperion:cart-added",this._onCartAdded),document.addEventListener(T,this._onHeaderState),document.addEventListener("visibilitychange",this._onVisibility),window.addEventListener("pageshow",this._onPageShow),document.addEventListener("htmx:beforeSwap",this._onBeforeSwap,!0);for(const t of R)this.addEventListener(t,this._onRequestError);if(typeof BroadcastChannel=="function"&&!this._channel)try{this._channel=new BroadcastChannel(ft),this._channel.addEventListener("message",this._onChannelMessage)}catch{this._channel=null}this._observeBadge(),this.updateComplete.then(()=>{var t,e;(t=this.shadowRoot)==null||t.addEventListener("click",this._onShadowClick),(e=this.shadowRoot)==null||e.addEventListener("change",this._onShadowChange)})}async _adoptSharedTailwind(){if(!(!this.shadowRoot||this._tailwindAdopted))return this._adopting?this._adopting:(this._adopting=(async()=>{const t=await Et(),e=this.shadowRoot;if(!e||this._tailwindAdopted)return;const i=e.adoptedStyleSheets||[],s=t.map(n=>n.sheet).filter(n=>n&&!i.includes(n));s.length&&(e.adoptedStyleSheets=[...i,...s]);for(const n of t){if(!n.href||Array.from(e.querySelectorAll("link[data-hyperion-theme-copy]")).some(l=>l.getAttribute("href")===n.href))continue;const a=document.createElement("link");a.rel="stylesheet",a.href=n.href,a.setAttribute("data-hyperion-theme-copy",""),e.appendChild(a)}this._tailwindAdopted=t.length>0})().finally(()=>{this._adopting=null}),this._adopting)}disconnectedCallback(){var t,e;super.disconnectedCallback(),this.removeEventListener("keydown",this._onKeyDown),document.removeEventListener("keydown",this._onKeyDown),document.removeEventListener("hyperion:cart-changed",this._onCartChanged),document.removeEventListener("hyperion:cart-added",this._onCartAdded),document.removeEventListener(T,this._onHeaderState),document.removeEventListener("visibilitychange",this._onVisibility),window.removeEventListener("pageshow",this._onPageShow),document.removeEventListener("htmx:beforeSwap",this._onBeforeSwap,!0);for(const i of R)this.removeEventListener(i,this._onRequestError);this._channel&&(this._channel.removeEventListener("message",this._onChannelMessage),this._channel.close(),this._channel=null),(t=this.shadowRoot)==null||t.removeEventListener("click",this._onShadowClick),(e=this.shadowRoot)==null||e.removeEventListener("change",this._onShadowChange);for(const i of this._qtyLines.values())clearTimeout(i.timer);this._qtyLines.clear(),this._statusFrame&&cancelAnimationFrame(this._statusFrame),this._statusFrame=0,this._badgeObserver&&(this._badgeObserver.disconnect(),this._badgeObserver=null),this._open&&(k(),b(!1,this)),this._restoreTriggerLink()}_renderError(){return c`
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
                <p part="status" role="status" data-hyperion-minicart-status></p>
                <div part="item-list" data-hyperion-minicart-list>
                    ${this._renderBody()}
                </div>
                <footer part="footer">
                    ${(t=this._parts)!=null&&t.footer?A(this._parts,C(this._parts.footer)):d}
                    <slot name="footer"></slot>
                </footer>
            </aside>
        `}}y(L,"properties",{count:{type:Number,reflect:!0},triggerLabel:{type:String,attribute:"trigger-label"},triggerCountLabel:{type:String,attribute:"trigger-count-label"},emptyMessage:{type:String,attribute:"empty-message"},closeLabel:{type:String,attribute:"close-label"},fragmentUrl:{type:String,attribute:"fragment-url"},triggerUrl:{type:String,attribute:"trigger-url"},removeConfirm:{type:String,attribute:"remove-confirm"},titleLabel:{type:String,attribute:"title-label"},errorLabel:{type:String,attribute:"error-label"},retryLabel:{type:String,attribute:"retry-label"},removeLabel:{type:String,attribute:"remove-label"},emptyLabel:{type:String,attribute:"empty-label"},continueLabel:{type:String,attribute:"continue-label"},crosssellLabel:{type:String,attribute:"crosssell-label"},lineUpdatedLabel:{type:String,attribute:"line-updated-label"},lineRemovedLabel:{type:String,attribute:"line-removed-label"},_countText:{state:!0},_open:{state:!0},_loading:{state:!0},_parts:{state:!0},_error:{state:!0},_notice:{state:!0}}),y(L,"styles",[G`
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
    `,Z]);const I="hyperion-mini-cart";var P;const kt=((P=window.hyperion)==null?void 0:P.define)??((r,t)=>(window.hyperionQueue=window.hyperionQueue||[]).push([r,t]));var _,Q;(Q=(_=window.hyperion)==null?void 0:_.isClaimed)!=null&&Q.call(_,I)||kt(I,L);
//# sourceMappingURL=hyperion-mini-cart.B8Y6iAQs.js.map
