var y=Object.defineProperty;var g=(t,i,e)=>i in t?y(t,i,{enumerable:!0,configurable:!0,writable:!0,value:e}):t[i]=e;var h=(t,i,e)=>g(t,typeof i!="symbol"?i+"":i,e);import{w as c,i as w,a as E,A as T,b as f}from"./lit-element.CJ7RUaGP.js";import{r as A}from"./motion-styles.6ET9iPU_.js";const k=6e3,x=3500,S=8e3,L=1e3,C=1200,M=["success","error","warning","info"],_=["data-error-generic","data-error-network","data-error-status","data-error-rate-limit"],O={success:c`<circle cx="12" cy="12" r="9"></circle><path d="M8 12.5l2.75 2.75L16 10"></path>`,error:c`<circle cx="12" cy="12" r="9"></circle><path d="M9 9l6 6M15 9l-6 6"></path>`,warning:c`<path d="M12 3.75 2.75 20h18.5L12 3.75z"></path><path d="M12 10v4.25M12 17.25h.01"></path>`,info:c`<circle cx="12" cy="12" r="9"></circle><path d="M12 11v5.25M12 7.75h.01"></path>`},P=()=>typeof HTMLElement<"u"&&typeof HTMLElement.prototype.showPopover=="function",D=t=>t.getElementById("hyperion-notification")??t.querySelector("hyperion-notification[data-hyperion-notification]");let l=null;const v=new WeakSet,u=new WeakMap;function F(t){const i=t.currentTarget,e=D(i);e&&typeof e.show=="function"&&e.show(t.detail??{})}function I(t){clearTimeout(u.get(t)),t.setAttribute("data-hyperion-added",""),u.set(t,setTimeout(()=>{u.delete(t),t.removeAttribute("data-hyperion-added")},C))}function U(t){const i=t.target;if(!(i instanceof Element))return;const e=i.closest("form")??i.form??null;if(!e)return;const s=new Set(e.querySelectorAll('button[type="submit"], button[data-hyperion-atc]'));if(e.id)for(const r of e.ownerDocument.querySelectorAll("button[form]"))r.getAttribute("form")===e.id&&s.add(r);s.forEach(I)}const o=class o extends w{constructor(){super();h(this,"_dismiss",()=>{this._clearTimer(),this._hovered=!1,this._focused=!1,this.setAttribute("hidden","")});this.autoClose=k,this.closeLabel="Dismiss notification",this.tone="",this._timer=null,this._remaining=0,this._startedAt=0,this._hovered=!1,this._focused=!1,this._popover=!1,this._onPointerEnter=()=>{this._hovered=!0,this._pauseTimer()},this._onPointerLeave=()=>{this._hovered=!1,this._resumeTimer()},this._onFocusIn=()=>{this._focused=!0,this._pauseTimer()},this._onFocusOut=e=>{const s=e.relatedTarget;s&&typeof this.contains=="function"&&this.contains(s)||(this._focused=!1,this._resumeTimer())},this._onKeyDown=e=>{e.key==="Escape"&&this._dismiss()}}static install(e){!e||v.has(e)||(v.add(e),e.addEventListener("hyperion:notify",F),e.addEventListener("hyperion:cart-added",U))}connectedCallback(){super.connectedCallback(),o.install(this.ownerDocument),this._carryErrorStrings(),this.addEventListener("pointerenter",this._onPointerEnter),this.addEventListener("pointerleave",this._onPointerLeave),this.addEventListener("focusin",this._onFocusIn),this.addEventListener("focusout",this._onFocusOut),this.addEventListener("keydown",this._onKeyDown),P()&&(this.hasAttribute("popover")||this.setAttribute("popover","manual"),this._popover=!0),this._syncPopover(!1),this._startTimer(),this._hiddenObserver=new MutationObserver(()=>{this._clearTimer(),this._syncPopover(!0),this._startTimer()}),this._hiddenObserver.observe(this,{attributes:!0,attributeFilter:["hidden"]})}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener("pointerenter",this._onPointerEnter),this.removeEventListener("pointerleave",this._onPointerLeave),this.removeEventListener("focusin",this._onFocusIn),this.removeEventListener("focusout",this._onFocusOut),this.removeEventListener("keydown",this._onKeyDown),this._clearTimer(),this._hiddenObserver&&(this._hiddenObserver.disconnect(),this._hiddenObserver=null)}updated(e){e.has("autoClose")&&(this._clearTimer(),this._startTimer())}_carryErrorStrings(){l===null&&_.some(e=>this.hasAttribute(e))&&(l=_.map(e=>[e,this.getAttribute(e)]));for(const[e,s]of l??[])s!==null&&!this.hasAttribute(e)&&this.setAttribute(e,s)}_syncPopover(e){if(!(!this._popover||!this.isConnected))try{const s=this.matches(":popover-open");if(this.hasAttribute("hidden")){s&&this.hidePopover();return}s&&e&&this.hidePopover(),(!s||e)&&this.showPopover()}catch{this._popover=!1,this.removeAttribute("popover")}}_startTimer(){this.hasAttribute("hidden")||!this.autoClose||this.autoClose<=0||(this._remaining=this.autoClose,!(this._hovered||this._focused)&&this._schedule(this._remaining))}_schedule(e){this._startedAt=Date.now(),this._timer=setTimeout(()=>this._dismiss(),e)}_pauseTimer(){if(!this._timer)return;const e=Date.now()-this._startedAt;this._remaining=Math.max(this._remaining-e,L),clearTimeout(this._timer),this._timer=null}_resumeTimer(){this._timer||this._hovered||this._focused||this.hasAttribute("hidden")||!this.autoClose||this.autoClose<=0||this._schedule(this._remaining||this.autoClose)}_clearTimer(){this._timer&&(clearTimeout(this._timer),this._timer=null),this._remaining=0}dismiss(){this._dismiss()}show({tone:e,text:s,autoClose:r}={}){const m=String(s??"").trim();if(m==="")return;const n=M.includes(e)?e:"error";let a;r===!1?a=0:typeof r=="number"&&r>=0?a=r:a=n==="success"?x:S;const d=this.ownerDocument.createElement("p");d.className="font-medium",d.textContent=m,this.replaceChildren(d),this.setAttribute("role",n==="error"?"alert":"status"),this.setAttribute("aria-live",n==="error"?"assertive":"polite"),this.setAttribute("data-tone",n),this.setAttribute("auto-close",String(a)),this.hidden=!0,this.hidden=!1}render(){const e=O[this.tone];return f`
            <div class="row">
                ${e?f`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${e}</svg>`:T}
                <div class="body"><slot></slot></div>
            </div>
            <button
                type="button"
                class="close"
                aria-label="${this.closeLabel}"
                @click="${this._dismiss}">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
            </button>
        `}};h(o,"properties",{autoClose:{type:Number,attribute:"auto-close"},closeLabel:{type:String,attribute:"close-label"},tone:{type:String,attribute:"data-tone"}}),h(o,"styles",[E`
        :host {
            display: block;
            position: relative;
        }
        :host([hidden]) {
            display: none;
        }
        /* The browser's popover box (centered, bordered, canvas colors) gives
           way to the toast chrome of the theme stylesheet. */
        :host([popover]) {
            inset: auto;
            margin: 0;
            border: 0;
            overflow: visible;
            background: transparent;
            color: inherit;
        }
        .row {
            display: flex;
            align-items: flex-start;
            gap: 0.5rem;
        }
        .icon {
            flex: none;
            width: 1.25rem;
            height: 1.25rem;
            stroke: currentColor;
            fill: none;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
        }
        .body {
            min-width: 0;
        }
        ::slotted(p) {
            margin: 0;
        }
        ::slotted(a[data-hyperion-notification-action]) {
            display: inline-flex;
            align-items: center;
            min-block-size: 1.5rem;
            margin-block-start: 0.25rem;
            border-radius: 0.25rem;
            color: inherit;
            font-weight: 600;
            text-decoration: underline;
            text-underline-offset: 2px;
        }
        ::slotted(a[data-hyperion-notification-action]:focus-visible) {
            outline: 2px solid currentColor;
            outline-offset: 2px;
        }
        .close {
            position: absolute;
            top: 0;
            inset-inline-end: 0;
            width: 2.75rem;
            height: 2.75rem;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 0;
            background: transparent;
            border: 0;
            border-radius: 9999px;
            color: inherit;
            cursor: pointer;
            opacity: 0.75;
            transition: opacity var(--hyperion-motion-fast) var(--hyperion-ease-standard), background-color var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }
        .close:hover {
            opacity: 1;
            background-color: rgba(255, 255, 255, 0.12);
        }
        .close:focus-visible {
            opacity: 1;
            outline: 2px solid currentColor;
            outline-offset: -4px;
        }
        .close svg {
            width: 1rem;
            height: 1rem;
            stroke: currentColor;
            fill: none;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
        }
    `,A]);let p=o;var b;const R=((b=window.hyperion)==null?void 0:b.define)??((t,i)=>(window.hyperionQueue=window.hyperionQueue||[]).push([t,i]));R("hyperion-notification",p);
//# sourceMappingURL=hyperion-notification.B0nmhFSK.js.map
