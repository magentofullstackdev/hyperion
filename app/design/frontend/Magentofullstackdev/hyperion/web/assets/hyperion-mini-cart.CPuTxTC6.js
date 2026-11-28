var A=Object.defineProperty;var E=(n,t,e)=>t in n?A(n,t,{enumerable:!0,configurable:!0,writable:!0,value:e}):n[t]=e;var g=(n,t,e)=>E(n,typeof t!="symbol"?t+"":t,e);import{A as S,E as q,i as $,a as O,b as d}from"./lit-element.CGWggwb8.js";import{l as R,u as k,d as F,t as N}from"./scroll-lock.CZCs9K_a.js";import{H as Q}from"./confirm.kvQy-MS6.js";import{r as I}from"./motion-styles._IaYuIfJ.js";/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const M={CHILD:2},D=n=>(...t)=>({_$litDirective$:n,values:t});class H{constructor(t){}get _$AU(){return this._$AM._$AU}_$AT(t,e,i){this._$Ct=t,this._$AM=e,this._$Ci=i}_$AS(t,e){return this.update(t,e)}update(t,e){return this.render(...e)}}/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */class v extends H{constructor(t){if(super(t),this.it=S,t.type!==M.CHILD)throw Error(this.constructor.directiveName+"() can only be used in child bindings")}render(t){if(t===S||t==null)return this._t=void 0,this.it=t;if(t===q)return t;if(typeof t!="string")throw Error(this.constructor.directiveName+"() called with a non-string value");if(t===this.it)return this._t;this.it=t;const e=[t];return e.raw=e,this._t={_$litType$:this.constructor.resultType,strings:e,values:[]}}}v.directiveName="unsafeHTML",v.resultType=1;const P=D(v),x="[data-hyperion-minicart-remove]",f="[data-hyperion-minicart-qty-step]",c="[data-hyperion-minicart-qty]",u="[data-hyperion-minicart-item]",U="[data-hyperion-minicart-update-url]",p="#hyperion-cart-items",B=250;function _(n){const t=n.getAttribute("step"),e=t===null||t===""?NaN:Number(t),i=Number.isFinite(e)&&e>0,r=t==="any"||i&&!Number.isInteger(e),s=l=>{const h=r?parseFloat(l):parseInt(l,10);return Number.isFinite(h)?Math.round(h*1e4)/1e4:NaN},o=s(n.getAttribute("min")),a=s(n.getAttribute("max"));return{parse:s,step:i?e:1,min:Number.isFinite(o)?o:r?0:1,minExclusive:!Number.isFinite(o)&&r,max:Number.isFinite(a)?a:1/0}}function b(n,t){return Number.isFinite(t)?n.minExclusive?t>n.min:t>=n.min:!1}const T=[["href","data-hyperion-href"],["aria-label","data-hyperion-aria-label"]];function L(n){for(const t of n.children)if(t.tagName==="A"&&t.getAttribute("slot")==="trigger")return t;return null}function y(){for(const n of document.cookie.split(";")){const t=n.trim();if(t.indexOf("form_key=")===0)return t.substring(9)}return""}let m=null;async function K(){return m||(m=(async()=>{const n=document.querySelector('link[rel="stylesheet"][data-hyperion-theme-css]')||document.querySelector('link[rel="stylesheet"][href*="/assets/entry."]');if(!n)return null;try{const t=await fetch(n.href,{credentials:"same-origin"});if(!t.ok)return null;const e=await t.text(),i=new CSSStyleSheet;return i.replaceSync(e),i}catch{return null}})(),m)}class w extends ${constructor(){super(),this.count=0,this.triggerLabel="",this.triggerCountLabel="",this._countText="",this.emptyMessage="",this.closeLabel="",this.fragmentUrl="",this.triggerUrl="",this.removeConfirm="",this._open=!1,this._loading=!1,this._bodyHtml="",this._stale=!0,this._onKeyDown=this._onKeyDown.bind(this),this._onCartChanged=()=>this._markStale(),this._onShadowClick=this._onShadowClick.bind(this),this._onShadowChange=this._onShadowChange.bind(this),this._onTriggerSlotChange=()=>this._neutralizeTriggerLink(),this._pendingFocus=null,this._qtyLines=new Map}_neutralizeTriggerLink(){const t=L(this);if(!(!t||!t.hasAttribute("href"))){for(const[e,i]of T)t.hasAttribute(e)&&(t.setAttribute(i,t.getAttribute(e)),t.removeAttribute(e));t.setAttribute("role","presentation"),t.setAttribute("tabindex","-1")}}_restoreTriggerLink(){const t=L(this);if(!(!t||!t.hasAttribute("data-hyperion-href"))){for(const[e,i]of T)t.hasAttribute(i)&&(t.setAttribute(e,t.getAttribute(i)),t.removeAttribute(i));t.removeAttribute("role"),t.removeAttribute("tabindex")}}updated(t){t.has("_open")&&(this._open?(this.setAttribute("open",""),R()):(this.removeAttribute("open"),k()))}_observeBadge(){this._badgeObserver||(this._badgeObserver=new MutationObserver(()=>this._syncCountFromBadge()),this._badgeObserver.observe(this,{childList:!0,subtree:!0,characterData:!0}),this._syncCountFromBadge())}_syncCountFromBadge(){const t=this.querySelector("#hyperion-mini-cart-count");if(!t)return;const e=(t.textContent||"").trim();this._countText=e;const i=parseInt(e,10)||0;i!==this.count&&(this.count=i,this._markStale())}_triggerName(){const t=this._countText;if(!t)return this.triggerLabel;const e=this.triggerCountLabel;return e?e.includes("%1")?e.replace("%1",t):`${e} ${t}`:`${this.triggerLabel} ${t}`.trim()}_markStale(){this._stale=!0,this._open&&!this._updating&&this._qtyLines.size===0&&this._fetchFragment()}refresh(){this._markStale()}_onShadowClick(t){const e=t.target.closest(f);if(e){t.preventDefault(),this._stepQty(e);return}const i=t.target.closest(x);if(!i)return;t.preventDefault();const r=i.getAttribute("data-remove-url");if(!r)return;const s=this.removeConfirm;(s?Q.ask(s):Promise.resolve(!0)).then(a=>{a&&this._removeItem(r,i)})}_onShadowChange(t){const e=t.target.closest(c);if(!e)return;const i=_(e);this._queueQty(e,i,i.parse(e.value),c)}_stepQty(t){var l;const e=t.closest(u),i=e==null?void 0:e.querySelector(c);if(!i)return;const r=Math.sign(parseInt(t.getAttribute("data-hyperion-minicart-qty-step"),10)||0);if(r===0)return;const s=_(i),o=((l=this._qtyLines.get(this._itemIdOf(i)))==null?void 0:l.pending)??s.parse(i.value),a=Math.round(((Number.isFinite(o)?o:0)+r*s.step)*1e4)/1e4;!b(s,a)||a>s.max||this._queueQty(i,s,a,`${f.slice(0,-1)}="${t.getAttribute("data-hyperion-minicart-qty-step")}"]`)}_itemIdOf(t){var e;return((e=t.closest(u))==null?void 0:e.getAttribute("data-item-id"))||""}_queueQty(t,e,i,r){var h;const s=t.closest(u),o=(h=t.closest(U))==null?void 0:h.getAttribute("data-hyperion-minicart-update-url"),a=this._itemIdOf(t);let l=this._qtyLines.get(a);if(!s||!o||!a||!b(e,i)){t.value=String(l?l.pending:t.getAttribute("value")||"1");return}l||(l={url:o,pending:i,sent:null,confirmed:e.parse(t.getAttribute("value")),timer:null},this._qtyLines.set(a,l)),l.pending=i,this._pendingFocus={itemId:a,selector:r},this._paintQty(s,i),clearTimeout(l.timer),l.timer=setTimeout(()=>{l.timer=null,l.sent===null&&this._flushQty(a)},B)}_paintQty(t,e){const i=t.querySelector(c);if(!i)return;const r=_(i);i.value=String(e);for(const s of t.querySelectorAll(f)){const o=Math.sign(parseInt(s.getAttribute("data-hyperion-minicart-qty-step"),10)||0),a=Math.round((e+o*r.step)*1e4)/1e4;s.disabled=!b(r,a)||a>r.max}}_itemOf(t){var e;return((e=this.shadowRoot)==null?void 0:e.querySelector(`${u}[data-item-id="${t}"]`))||null}_flushQty(t){var a;const e=this._qtyLines.get(t);if(!e||e.sent!==null||e.timer!==null)return;if(e.pending===e.confirmed){this._settleQty(t);return}const i={update_cart_action:"update_qty",[`cart[${t}][qty]`]:e.pending},r=window.htmx;if(!r||typeof r.ajax!="function"){this._qtyLines.delete(t),this._post(e.url,i,[]);return}e.sent=e.pending;const s=(a=this._itemOf(t))==null?void 0:a.querySelector(x);s&&(s.disabled=!0);const o=document.querySelector(p);r.ajax("POST",e.url,{source:this,target:o?p:this,swap:o?"outerHTML":"none",values:{...i,form_key:y()}}).finally(()=>{this._qtyLines.get(t)===e&&(e.confirmed=e.sent,e.sent=null,this._flushQty(t))})}_settleQty(t){this._qtyLines.delete(t),this._qtyLines.size===0&&this._markStale()}_repaintPendingQty(){for(const[t,e]of this._qtyLines){const i=this._itemOf(t);i&&this._paintQty(i,e.pending)}}_removeItem(t,e){var r;const i=this._itemIdOf(e);clearTimeout((r=this._qtyLines.get(i))==null?void 0:r.timer),this._qtyLines.delete(i),this._post(t,{},[e])}_post(t,e,i){const r=window.htmx;if(!r||typeof r.ajax!="function"){const o=document.createElement("form");o.method="post",o.action=t;for(const[a,l]of Object.entries({...e,form_key:y()})){const h=document.createElement("input");h.type="hidden",h.name=a,h.value=String(l),o.appendChild(h)}document.body.appendChild(o),o.submit();return}i.forEach(o=>{o.disabled=!0}),this._updating=!0;const s=document.querySelector(p);r.ajax("POST",t,{source:this,target:s?p:this,swap:s?"outerHTML":"none",values:{...e,form_key:y()}}).finally(()=>{i.forEach(o=>{o.disabled=!1}),this._updating=!1,this._markStale()})}_restorePendingFocus(){var s;const t=this._pendingFocus;if(!t)return;this._pendingFocus=null;const e=(s=this.shadowRoot)==null?void 0:s.querySelector(`${u}[data-item-id="${t.itemId}"]`);if(!e)return;const i=e.querySelector(t.selector),r=i&&!i.disabled?i:e.querySelector(c);r==null||r.focus()}_fetchFragment(){return this.fragmentUrl?this._fetching?(this._refetchQueued=!0,this._fetching):(this._fetching=this._fetchFragmentOnce().finally(()=>(this._fetching=null,this._refetchQueued?(this._refetchQueued=!1,this._fetchFragment()):this.updateComplete.then(()=>{this._repaintPendingQty(),this._restorePendingFocus()}))),this._fetching):Promise.resolve()}async _fetchFragmentOnce(){this._loading=!0;try{const t=await fetch(this.fragmentUrl,{credentials:"same-origin",headers:{Accept:"text/html, */*;q=0.8","HX-Request":"true"}});if(!t.ok){this.dispatchEvent(new CustomEvent("hyperion-mini-cart-error",{bubbles:!0,composed:!0,detail:{status:t.status}}));return}this._bodyHtml=await t.text(),this._stale=!1}catch{this.dispatchEvent(new CustomEvent("hyperion-mini-cart-error",{bubbles:!0,composed:!0,detail:{status:0}}))}finally{this._loading=!1}}async openPanel(t){t&&t.preventDefault(),F(),this._open=!0;const e=this._adoptSharedTailwind();this.fragmentUrl&&(!this._bodyHtml||this._stale)&&await this._fetchFragment(),await e,requestAnimationFrame(()=>{var i,r;(r=(i=this.shadowRoot)==null?void 0:i.querySelector('[part="panel"] header button'))==null||r.focus()})}close(){var t,e;this._open=!1,(e=(t=this.shadowRoot)==null?void 0:t.querySelector('[part="trigger"]'))==null||e.focus({preventScroll:!0})}_onKeyDown(t){var e;if(this._open){if(t.key==="Escape"){this.close();return}if(t.key==="Tab"&&t.currentTarget===this){const i=(e=this.shadowRoot)==null?void 0:e.querySelector('[part="panel"]');i&&N(t,i)}}}connectedCallback(){super.connectedCallback(),this._adoptSharedTailwind(),this._neutralizeTriggerLink(),this.addEventListener("keydown",this._onKeyDown),document.addEventListener("keydown",this._onKeyDown),document.addEventListener("hyperion:cart-changed",this._onCartChanged),this._observeBadge(),this.updateComplete.then(()=>{var t,e;(t=this.shadowRoot)==null||t.addEventListener("click",this._onShadowClick),(e=this.shadowRoot)==null||e.addEventListener("change",this._onShadowChange)})}async _adoptSharedTailwind(){if(!this.shadowRoot||this._tailwindAdopted)return;const t=await K();if(!t||!this.shadowRoot)return;const e=this.shadowRoot.adoptedStyleSheets||[];e.includes(t)||(this.shadowRoot.adoptedStyleSheets=[...e,t],this._tailwindAdopted=!0)}disconnectedCallback(){var t,e;super.disconnectedCallback(),this.removeEventListener("keydown",this._onKeyDown),document.removeEventListener("keydown",this._onKeyDown),document.removeEventListener("hyperion:cart-changed",this._onCartChanged),(t=this.shadowRoot)==null||t.removeEventListener("click",this._onShadowClick),(e=this.shadowRoot)==null||e.removeEventListener("change",this._onShadowChange);for(const i of this._qtyLines.values())clearTimeout(i.timer);this._qtyLines.clear(),this._badgeObserver&&(this._badgeObserver.disconnect(),this._badgeObserver=null),this._open&&k(),this._restoreTriggerLink()}render(){return d`
            <button
                part="trigger"
                aria-label="${this._triggerName()}"
                aria-haspopup="dialog"
                aria-expanded="${this._open}"
                aria-controls="hyperion-mini-cart-panel"
                @click=${this.openPanel}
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
                aria-label="${this.triggerLabel}"
                aria-hidden="${!this._open}"
                ?inert=${!this._open}
            >
                <header part="header">
                    <slot name="title"></slot>
                    <button aria-label="${this.closeLabel}" @click=${this.close}>
                        &#x2715;
                    </button>
                </header>
                <div part="item-list">
                    ${this._loading?d`<slot name="loading"></slot>`:this._bodyHtml?d`${P(this._bodyHtml)}`:d`<slot name="empty-message">${this.emptyMessage}</slot>`}
                </div>
                <footer part="footer">
                    <slot name="footer"></slot>
                </footer>
            </aside>
        `}}g(w,"properties",{count:{type:Number,reflect:!0},triggerLabel:{type:String,attribute:"trigger-label"},triggerCountLabel:{type:String,attribute:"trigger-count-label"},emptyMessage:{type:String,attribute:"empty-message"},closeLabel:{type:String,attribute:"close-label"},fragmentUrl:{type:String,attribute:"fragment-url"},triggerUrl:{type:String,attribute:"trigger-url"},removeConfirm:{type:String,attribute:"remove-confirm"},_countText:{state:!0},_open:{state:!0},_loading:{state:!0},_bodyHtml:{state:!0}}),g(w,"styles",[O`
        :host {
            --panel-width: 32rem;
            --panel-background: rgb(var(--color-surface));
            --panel-overshoot-color: rgb(var(--color-surface));
            --panel-header-background: rgb(var(--color-surface-raised));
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
            display: flex;
            flex-direction: column;
            transform: translateX(100%);
            /* Hidden while closed: the panel sits just past the right edge and
               its 40px shadow would otherwise shade the page along that edge.
               visibility flips at the end of the closing slide (this rule's
               transition) and at once when opening (the open rule's 0s
               transition), so the focus can move into the panel in the same
               frame. */
            visibility: hidden;
            transition: transform var(--transition-exit-duration) var(--hyperion-ease-in), visibility var(--transition-exit-duration);
            z-index: 9999;
        }

        :host([open]) [part="panel"] {
            transform: translateX(0);
            visibility: visible;
            transition: transform var(--transition-duration) var(--hyperion-ease-drawer), visibility 0s;
        }

        header[part="header"] {
            display: flex;
            align-items: center;
            justify-content: space-between;
            background: var(--panel-header-background);
            padding: 1rem;
            border-bottom: 1px solid rgb(var(--color-subtle));
            flex-shrink: 0;
        }

        header[part="header"] button {
            background: transparent;
            border: none;
            cursor: pointer;
            color: var(--panel-text-color);
            font-size: 1.25rem;
            line-height: 1;
            padding: 0.25rem 0.5rem;
            border-radius: 0.25rem;
        }

        header[part="header"] button:hover {
            background: rgba(0, 0, 0, 0.05);
        }

        header[part="header"] button:focus-visible {
            outline: 2px solid var(--panel-focus-ring);
            outline-offset: 2px;
        }

        [part="item-list"] {
            flex: 1 1 auto;
            overflow-y: auto;
            padding: 0;
        }

        /* The fragment markup uses <ul role="list"> -- browsers still show
           disc bullets on those unless we explicitly strip them inside the
           component's scope. Same for the implicit left padding. */
        [part="item-list"] ul {
            list-style: none;
            margin: 0;
            padding: 0;
        }

        footer[part="footer"] {
            padding: 1rem;
            border-top: 1px solid rgb(var(--color-subtle));
            flex-shrink: 0;
        }
    `,I]);var C;const z=((C=window.hyperion)==null?void 0:C.define)??((n,t)=>(window.hyperionQueue=window.hyperionQueue||[]).push([n,t]));z("hyperion-mini-cart",w);
//# sourceMappingURL=hyperion-mini-cart.CPuTxTC6.js.map
