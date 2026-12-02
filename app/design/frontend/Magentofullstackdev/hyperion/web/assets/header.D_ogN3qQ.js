var Qe=Object.defineProperty;var Ge=(t,e,o)=>e in t?Qe(t,e,{enumerable:!0,configurable:!0,writable:!0,value:o}):t[e]=o;var T=(t,e,o)=>Ge(t,typeof e!="symbol"?e+"":e,o);import{i as se,a as G,b as P,A as v,w as U}from"./entry.bDwYhumc.js";const ae=["a[href]","button:not([disabled])",'input:not([disabled]):not([type="hidden"])',"select:not([disabled])","textarea:not([disabled])","summary",'[tabindex]:not([tabindex="-1"])'].join(", ");function le(t){return t.hidden||t.hasAttribute("inert")||t.getAttribute("aria-hidden")==="true"}function Oe(t){const e=[],o=n=>{for(const r of n.children??[]){if(r.localName==="slot"){const i=r.assignedElements({flatten:!0}).filter(s=>r.name||!s.getAttribute("slot"));for(const s of i)le(s)||(s.matches(ae)&&e.push(s),o(s));continue}le(r)||(r.matches(ae)&&e.push(r),o(r.shadowRoot??r))}};return o(t),e}function Me(t=document){var o;let e=t.activeElement;for(;(o=e==null?void 0:e.shadowRoot)!=null&&o.activeElement;)e=e.shadowRoot.activeElement;return e}function Xe(t,e){if(t.key!=="Tab")return!1;const o=Oe(e);if(o.length===0)return t.preventDefault(),!0;const n=o[0],r=o[o.length-1],i=Me(),s=o.includes(i);return t.shiftKey?(!s||i===n)&&(t.preventDefault(),r.focus()):(!s||i===r)&&(t.preventDefault(),n.focus()),!0}function Ye(t){if(t.localName==="textarea"||t.isContentEditable)return!0;if(t.localName!=="input")return!1;const e=(t.getAttribute("type")||"text").toLowerCase();return!["button","checkbox","radio","submit","reset","file","range","color","image"].includes(e)}function Je(t,{avoidTextEntry:e=!1}={}){const o=Oe(t),n=(e?o.find(r=>!Ye(r)):void 0)??o[0];return n?(n.focus({preventScroll:!0}),!0):!1}let M=0,w=null;const ce=()=>document.documentElement.getBoundingClientRect().width;function Re(){if(M++,M>1)return;const t=document.body;w={overflow:t.style.overflow,paddingRight:t.style.paddingRight};const e=ce();t.style.overflow="hidden";const o=ce()-e;if(o>0){const n=parseFloat(getComputedStyle(t).paddingRight)||0;t.style.paddingRight=`${n+o}px`}t.setAttribute("data-hyperion-scroll-locked","")}function De(){if(M===0||(M--,M>0))return;const t=document.body;t.style.overflow=(w==null?void 0:w.overflow)??"",t.style.paddingRight=(w==null?void 0:w.paddingRight)??"",t.removeAttribute("data-hyperion-scroll-locked"),w=null}const de="hyperion-notification, #hyperion-notification, hyperion-confirm, dialog[open]";let S=[],q=new Set,L=null;const Ve=t=>t.parentElement??(t.parentNode instanceof ShadowRoot?t.parentNode.host:null),Ze=t=>t.matches(de)||t.querySelector(de)!==null;function et(t){var r;const e=new Set,o=((r=t==null?void 0:t.ownerDocument)==null?void 0:r.body)??document.body;let n=t;for(;n&&n!==o&&n!==document.documentElement;){const i=Ve(n);if(!i)break;for(const s of i.children)s!==n&&!Ze(s)&&e.add(s);n=i}return e}function $e(){const t=S[S.length-1],e=t?et(t):new Set;for(const n of q)e.has(n)||n.removeAttribute("inert");const o=new Set;for(const n of e)q.has(n)?o.add(n):n.hasAttribute("inert")||(n.setAttribute("inert",""),o.add(n));q=o}function Ie(t){t&&!L&&typeof MutationObserver=="function"?(L=new MutationObserver(e=>{e.some(o=>o.target.localName==="dialog")&&$e()}),L.observe(document.documentElement,{subtree:!0,attributes:!0,attributeFilter:["open"]})):!t&&L&&(L.disconnect(),L=null)}function Z(t,e){if(t)S.push(e);else{const o=S.lastIndexOf(e);if(o===-1)return;S.splice(o,1)}$e(),Ie(S.length>0)}function tt(){M=0,w=null;for(const t of q)t.removeAttribute("inert");S=[],q=new Set,Ie(!1)}function Pe(t=document){for(const e of t.querySelectorAll("hyperion-notification:not([hidden])"))typeof e.dismiss=="function"?e.dismiss():e.setAttribute("hidden","")}const zt=Object.freeze(Object.defineProperty({__proto__:null,dismissAllNotifications:Pe,lockBodyScroll:Re,resetScrollLock:tt,setPageInert:Z,unlockBodyScroll:De},Symbol.toStringTag,{value:"Module"})),qe=se`
    @media (prefers-reduced-motion: reduce) {
        *, ::before, ::after {
            transition-duration: 0.01ms !important;
            transition-delay: 0s !important;
            animation-duration: 0.01ms !important;
            animation-delay: 0s !important;
            animation-iteration-count: 1 !important;
            scroll-behavior: auto !important;
        }
    }
`,he={sm:"(max-width: 639.98px)",md:"(max-width: 767.98px)",lg:"(max-width: 1023.98px)",xl:"(max-width: 1279.98px)"};class ee extends G{constructor(){super(),this.label="",this.menuLabel="",this.closeLabel="Close",this.placement="inline",this.drawerBelow="",this._open=!1,this._below=!0,this._locked=!1,this._returnTo=null,this._media=null,this._watchedQuery=void 0,this._onOutsideClick=this._onOutsideClick.bind(this),this._onFocusOut=this._onFocusOut.bind(this),this._onMediaChange=this._onMediaChange.bind(this)}connectedCallback(){super.connectedCallback(),document.addEventListener("click",this._onOutsideClick),this.addEventListener("focusout",this._onFocusOut),this._watchBreakpoint()}disconnectedCallback(){super.disconnectedCallback(),document.removeEventListener("click",this._onOutsideClick),this.removeEventListener("focusout",this._onFocusOut),this._unwatchBreakpoint(),this._release(),this._open&&(this._open=!1,this.removeAttribute("open"))}willUpdate(e){e.has("drawerBelow")&&this.isConnected&&this._watchedQuery!==(he[this.drawerBelow]??null)&&this._watchBreakpoint()}updated(e){var o;e.has("_open")&&((o=this.querySelector('[slot="trigger"]'))==null||o.setAttribute("aria-expanded",String(this._open)),this._open?(this.setAttribute("open",""),this._isDrawer()&&(this._hold(),Pe(),requestAnimationFrame(()=>{var r,i,s;if(!this._open)return;const n=(r=this.shadowRoot)==null?void 0:r.querySelector('[part="body"]');n&&Je(n,{avoidTextEntry:!0})||(s=(i=this.shadowRoot)==null?void 0:i.querySelector('[part="close"]'))==null||s.focus({preventScroll:!0})}))):(this.removeAttribute("open"),this._release()))}show(){if(this._open||this._isStatic())return;const e=Me();this._returnTo=e&&e!==document.body&&!this.contains(e)?e:null,this._setOpen(!0)}close(){this._close()}_hold(){this._locked||(this._locked=!0,Re(),Z(!0,this))}_release(){this._locked&&(this._locked=!1,De(),Z(!1,this))}_watchBreakpoint(){var o,n;this._unwatchBreakpoint();const e=he[this.drawerBelow]??null;if(this._watchedQuery=e,!e||typeof window.matchMedia!="function"){this._below=!0;return}this._media=window.matchMedia(e),this._below=this._media.matches===!0,(n=(o=this._media).addEventListener)==null||n.call(o,"change",this._onMediaChange)}_unwatchBreakpoint(){var e,o;(o=(e=this._media)==null?void 0:e.removeEventListener)==null||o.call(e,"change",this._onMediaChange),this._media=null,this._watchedQuery=void 0}_onMediaChange(e){this._below=e.matches===!0,!this._below&&this._open&&this._setOpen(!1)}_opener(){var e;return this.querySelector('[slot="trigger"]')??((e=this.shadowRoot)==null?void 0:e.querySelector('[part="trigger"]'))}_hasTrigger(){return this.querySelector('[slot="trigger"]')!==null||!this.drawerBelow}_isDrawer(){return this.placement==="drawer"&&!this._isStatic()}_isStatic(){return!!this.drawerBelow&&!this._below}_setOpen(e){this._open!==e&&(this._open=e,e||this._release(),this._emitToggle())}_toggle(){this._isStatic()||(this._returnTo=null,this._setOpen(!this._open))}_close(){if(!this._open)return;const e=this._hasTrigger()?this._opener():this._returnTo;this._returnTo=null,this._setOpen(!1),e!=null&&e.isConnected&&e.focus({preventScroll:!0})}_emitToggle(){const e={open:this._open};this.dispatchEvent(new CustomEvent("hyperion-dropdown-toggle",{bubbles:!0,composed:!0,detail:e})),this.dispatchEvent(new CustomEvent(this._open?"hyperion-dropdown-open":"hyperion-dropdown-close",{bubbles:!0,composed:!0,detail:e}))}_onOutsideClick(e){!this._open||this._isDrawer()||e.composedPath().includes(this)||this._setOpen(!1)}_onFocusOut(e){var n;if(!this._open||this._isDrawer())return;const o=e.relatedTarget;o instanceof Node&&!this.contains(o)&&!((n=this.shadowRoot)!=null&&n.contains(o))&&this._setOpen(!1)}_onBackdropClick(){this._close()}_onTriggerKey(e){switch(e.key){case"Enter":case" ":e.preventDefault(),this._toggle(),this._open&&!this._isDrawer()&&this.updateComplete.then(()=>this._focusFirstItem());break;case"ArrowDown":e.preventDefault(),this._setOpen(!0),this.updateComplete.then(()=>this._focusFirstItem());break;case"Escape":this._close();break}}_onPanelKey(e){if(e.key==="Tab"&&this._isDrawer()&&this._open){Xe(e,e.currentTarget);return}switch(e.key){case"Escape":this._close();break;case"ArrowDown":e.preventDefault(),this._focusNextItem(1);break;case"ArrowUp":e.preventDefault(),this._focusNextItem(-1);break}}_getMenuItems(){const e=this.shadowRoot.querySelector("slot:not([name])");return e?e.assignedElements({flatten:!0}).flatMap(o=>o.matches('[role="menuitem"], a, button')?[o]:[...o.querySelectorAll('[role="menuitem"], a, button')]):[]}_focusFirstItem(){var o;(o=this._getMenuItems()[0])==null||o.focus({preventScroll:!0})}_focusNextItem(e){var s;const o=this._getMenuItems();if(!o.length)return;const n=document.activeElement,i=(o.indexOf(n)+e+o.length)%o.length;(s=o[i])==null||s.focus({preventScroll:!0})}_renderHeader(){return P`
            <div part="header">
                <h2 part="title">${this.menuLabel}</h2>
                <button part="close" type="button" aria-label="${this.closeLabel||"Close"}" @click=${this._close}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M6 18L18 6M6 6l12 12"></path>
                    </svg>
                </button>
            </div>
        `}render(){if(this._isStatic())return P`<slot></slot>`;const e=this._isDrawer();return P`
            <slot name="trigger" @click=${this._toggle} @keydown=${this._onTriggerKey}></slot>
            <button
                part="trigger"
                aria-haspopup="${e?"dialog":v}"
                aria-expanded="${this._open}"
                @click=${this._toggle}
                @keydown=${this._onTriggerKey}
                ?hidden=${this.querySelector('[slot="trigger"]')!==null||!!this.drawerBelow}
            >
                <slot name="trigger-icon"></slot>
                <span>${this.label}</span>
            </button>
            <div
                part="backdrop"
                aria-hidden="${!this._open}"
                @click=${this._onBackdropClick}
            ></div>
            <div
                part="panel"
                role="${e?"dialog":v}"
                aria-modal="${e?"true":v}"
                aria-label="${e?this.menuLabel||v:v}"
                aria-hidden="${!this._open}"
                ?hidden=${!this._open}
                ?inert=${!this._open}
                @keydown=${this._onPanelKey}
            >
                ${e?this._renderHeader():v}
                <div part="body"><slot></slot></div>
            </div>
        `}}T(ee,"properties",{label:{type:String,reflect:!0},menuLabel:{type:String,attribute:"menu-label",reflect:!0},closeLabel:{type:String,attribute:"close-label"},placement:{type:String,reflect:!0},drawerBelow:{type:String,attribute:"drawer-below",reflect:!0},_open:{state:!0},_below:{state:!0}}),T(ee,"styles",[se`
        :host {
            --dropdown-background: rgb(var(--color-surface));
            --dropdown-overshoot-color: rgb(var(--color-surface));
            --dropdown-surface-raised: rgb(var(--color-surface-raised));
            --dropdown-border-radius: 0.25rem;
            --dropdown-border-color: rgb(var(--color-subtle));
            --dropdown-text-color: rgb(var(--color-secondary));
            --dropdown-focus-ring-color: rgb(var(--color-primary));
            --drawer-width: 20rem;
            --drawer-shadow: 0 10px 40px rgba(0, 0, 0, 0.25);
            --backdrop-color: rgba(0, 0, 0, 0.5);
            /* The drawer enters at the first duration and leaves at the
               second (motion tokens of the shared package). */
            --transition-duration: var(--hyperion-motion-slow);
            --transition-exit-duration: var(--hyperion-motion-base);
            display: inline-block;
            position: relative;
        }

        /* A drawer limited to small viewports is a block of the page above
           its breakpoint, and its panel is fixed below it. */
        :host([drawer-below]) {
            display: block;
        }

        [part="trigger"] {
            display: inline-flex;
            align-items: center;
            gap: 0.375rem;
            background: transparent;
            border: none;
            color: var(--dropdown-text-color);
            cursor: pointer;
            padding: 0.5rem 0.75rem;
            border-radius: var(--dropdown-border-radius);
        }

        [part="trigger"]:focus-visible,
        [part="close"]:focus-visible {
            outline: 2px solid var(--dropdown-focus-ring-color);
            outline-offset: 2px;
        }

        /* A slotted trigger replaces the built-in button: the hidden
           attribute must win over the inline-flex above, or the empty
           button keeps its padding (24px) next to the slotted one. */
        [part="trigger"][hidden] {
            display: none;
        }

        /* Inline and popover placements: a panel below the trigger that
           fades in with a slight scale (exit on the next shorter token). */
        [part="panel"] {
            position: absolute;
            top: calc(100% + 4px);
            inset-inline-start: 0;
            min-width: 100%;
            background: var(--dropdown-background);
            border: 1px solid var(--dropdown-border-color);
            border-radius: var(--dropdown-border-radius);
            z-index: 100;
            padding: 0.25rem 0;
        }

        [part="panel"][hidden] {
            display: none;
        }

        :host(:not([placement="drawer"])) [part="panel"] {
            transform-origin: top;
            transition: opacity var(--hyperion-motion-fast) var(--hyperion-ease-in), scale var(--hyperion-motion-fast) var(--hyperion-ease-in), display var(--hyperion-motion-fast) allow-discrete;
        }

        :host(:not([placement="drawer"])) [part="panel"][hidden] {
            opacity: 0;
            scale: 0.98;
        }

        :host([open]:not([placement="drawer"])) [part="panel"] {
            opacity: 1;
            scale: 1;
            transition: opacity var(--hyperion-motion-base) var(--hyperion-ease-out), scale var(--hyperion-motion-base) var(--hyperion-ease-out), display var(--hyperion-motion-base) allow-discrete;
        }

        @starting-style {
            :host([open]:not([placement="drawer"])) [part="panel"] {
                opacity: 0;
                scale: 0.98;
            }
        }

        [part="backdrop"] {
            display: none;
        }

        [part="header"] {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex: none;
            padding-block: 0.25rem;
            padding-inline: 1rem 0.25rem;
            border-bottom: 1px solid var(--dropdown-border-color);
            background: var(--dropdown-background);
        }

        [part="title"] {
            margin: 0;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            font-size: 1rem;
            font-weight: 600;
            line-height: 1.5rem;
            color: var(--dropdown-text-color);
        }

        /* 44 px target, the size the theme keeps for primary controls on phones. */
        [part="close"] {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex: none;
            width: 2.75rem;
            height: 2.75rem;
            padding: 0;
            border: none;
            border-radius: var(--dropdown-border-radius);
            background: transparent;
            color: var(--dropdown-text-color);
            cursor: pointer;
        }

        [part="close"]:hover {
            background: var(--dropdown-surface-raised);
        }

        [part="close"] svg {
            width: 1.25rem;
            height: 1.25rem;
        }

        /* Drawer placement -- fixed off-canvas sidebar from the right edge.
           Other placements (bottom-end, bottom-start, ...) keep the default
           popover styling above (absolute below the trigger). */
        :host([placement="drawer"]) {
            position: static;
        }

        :host([placement="drawer"]) [part="backdrop"] {
            display: block;
            position: fixed;
            inset: 0;
            background: var(--backdrop-color);
            opacity: 0;
            visibility: hidden;
            transition: opacity var(--transition-exit-duration) var(--hyperion-ease-in), visibility var(--transition-exit-duration);
            z-index: 9998;
        }

        :host([placement="drawer"][open]) [part="backdrop"] {
            opacity: 1;
            visibility: visible;
            transition: opacity var(--transition-duration) var(--hyperion-ease-out), visibility 0s;
        }

        :host([placement="drawer"]) [part="panel"] {
            position: fixed;
            top: 0;
            right: 0;
            bottom: 0;
            left: auto;
            /* The header stays at the top, the content below it scrolls. */
            display: flex;
            flex-direction: column;
            /* 100% of the viewport minus the scrollbar: a viewport unit
               includes the scrollbar and, with the root's stable gutter,
               overflows the page by its width. */
            width: 100%;
            max-width: var(--drawer-width);
            min-width: auto;
            background: var(--dropdown-background);
            border: none;
            border-radius: 0;
            /* The first shadow is a strip of the panel's color past
               its right edge: the entering curve overshoots its end by up to
               2% of the width (6px at 20rem) and the strip covers the gap
               that would show the page behind. At rest it lies outside the
               viewport. */
            box-shadow: 1rem 0 0 var(--dropdown-overshoot-color), var(--drawer-shadow);
            padding: 0;
            transform: translateX(100%);
            transition: transform var(--transition-exit-duration) var(--hyperion-ease-in), display var(--transition-exit-duration) allow-discrete;
            z-index: 9999;
            overflow: hidden;
        }

        /* Closed, the panel takes no box at all. Parked past the right edge
           it would still be layout: when an ancestor becomes its containing
           block (the header translated away on scroll), it widens the page,
           and a phone zooms the whole layout viewport out to show it.
           display switches at the end of the closing slide and at once
           when opening (allow-discrete), so the first control can take the
           focus in the frame the drawer opens; @starting-style gives the
           entering panel its off-screen first frame. A browser without them
           shows and hides the drawer at once. */
        :host([placement="drawer"]) [part="panel"][hidden] {
            display: none;
        }

        :host([placement="drawer"][open]) [part="panel"] {
            transform: translateX(0);
            transition: transform var(--transition-duration) var(--hyperion-ease-drawer), display var(--transition-duration) allow-discrete;
        }

        @starting-style {
            :host([placement="drawer"][open]) [part="panel"] {
                transform: translateX(100%);
            }
        }

        :host([placement="drawer"]) [part="body"] {
            flex: 1 1 auto;
            min-height: 0;
            overflow-y: auto;
            overscroll-behavior: contain;
        }

        /* A phone narrower than 360px: the drawer takes the whole width. */
        @media (max-width: 359.98px) {
            :host([placement="drawer"]) [part="panel"] {
                max-width: 100%;
            }
        }

        /* Anchor the panel to the right edge of the trigger for bottom-end. */
        :host([placement="bottom-end"]) [part="panel"] {
            inset-inline-start: auto;
            inset-inline-end: 0;
        }
    `,qe]);const ue="hyperion-dropdown";var Se;const ot=((Se=window.hyperion)==null?void 0:Se.define)??((t,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([t,e]));var z,xe;(xe=(z=window.hyperion)==null?void 0:z.isClaimed)!=null&&xe.call(z,ue)||ot(ue,ee);const Kt=Object.freeze(Object.defineProperty({__proto__:null},Symbol.toStringTag,{value:"Module"})),nt=6e3,rt=3500,it=8e3,st=1e3,at=1200,lt=["success","error","warning","info"],pe=["data-error-generic","data-error-network","data-error-status","data-error-rate-limit"],ct={success:U`<circle cx="12" cy="12" r="9"></circle><path d="M8 12.5l2.75 2.75L16 10"></path>`,error:U`<circle cx="12" cy="12" r="9"></circle><path d="M9 9l6 6M15 9l-6 6"></path>`,warning:U`<path d="M12 3.75 2.75 20h18.5L12 3.75z"></path><path d="M12 10v4.25M12 17.25h.01"></path>`,info:U`<circle cx="12" cy="12" r="9"></circle><path d="M12 11v5.25M12 7.75h.01"></path>`},dt=()=>typeof HTMLElement<"u"&&typeof HTMLElement.prototype.showPopover=="function",Q=t=>t.getElementById("hyperion-notification")??t.querySelector("hyperion-notification[data-hyperion-notification]");let X=null;const fe=new WeakSet,Y=new WeakMap,B=new WeakMap,me=new WeakSet;function Ne(t){let e;try{e=[...t.querySelectorAll("dialog[open]")].filter(r=>r.matches(":modal"))}catch{return null}const o=e.filter(r=>!e.some(i=>i!==r&&r.contains(i))),n=t.activeElement;return o.find(r=>n&&r.contains(n))??o.at(-1)??null}function Be(t){const e=B.get(t);return e!=null&&e.isConnected?e:(B.delete(t),null)}function Fe(t){var n;const e=t.ownerDocument,o=Be(e);B.delete(e),o?o.replaceWith(t):(n=e.body)==null||n.append(t)}function ht(t){const e=t.currentTarget,o=Q(e.ownerDocument);if(!o||!e.contains(o))return;const n=Ne(e.ownerDocument);n&&!o.hidden&&o.hasAttribute("popover")?He(o,n):Fe(o)}function He(t,e){me.has(e)||(me.add(e),e.addEventListener("close",ht)),e.append(t)}function ut(t){const e=t.currentTarget,o=Q(e);o&&typeof o.show=="function"&&o.show(t.detail??{})}function pt(t){clearTimeout(Y.get(t)),t.setAttribute("data-hyperion-added",""),Y.set(t,setTimeout(()=>{Y.delete(t),t.removeAttribute("data-hyperion-added")},at))}function ft(t){const e=t.target;if(!(e instanceof Element))return;const o=e.closest("form")??e.form??null;if(!o)return;const n=new Set(o.querySelectorAll('button[type="submit"], button[data-hyperion-atc]'));if(o.id)for(const r of o.ownerDocument.querySelectorAll("button[form]"))r.getAttribute("form")===o.id&&n.add(r);n.forEach(pt)}const N=class N extends G{constructor(){super();T(this,"_dismiss",()=>{this._clearTimer(),this._hovered=!1,this._focused=!1,this.setAttribute("hidden","")});this.autoClose=nt,this.closeLabel="Dismiss notification",this.tone="",this._timer=null,this._remaining=0,this._startedAt=0,this._hovered=!1,this._focused=!1,this._popover=!1,this._onPointerEnter=()=>{this._hovered=!0,this._pauseTimer()},this._onPointerLeave=()=>{this._hovered=!1,this._resumeTimer()},this._onFocusIn=()=>{this._focused=!0,this._pauseTimer()},this._onFocusOut=o=>{const n=o.relatedTarget;n&&typeof this.contains=="function"&&this.contains(n)||(this._focused=!1,this._resumeTimer())},this._onKeyDown=o=>{o.key==="Escape"&&this._dismiss()}}static install(o){!o||fe.has(o)||(fe.add(o),o.addEventListener("hyperion:notify",ut),o.addEventListener("hyperion:cart-added",ft))}connectedCallback(){super.connectedCallback(),N.install(this.ownerDocument),this._carryErrorStrings(),this.addEventListener("pointerenter",this._onPointerEnter),this.addEventListener("pointerleave",this._onPointerLeave),this.addEventListener("focusin",this._onFocusIn),this.addEventListener("focusout",this._onFocusOut),this.addEventListener("keydown",this._onKeyDown),dt()&&(this.hasAttribute("popover")||this.setAttribute("popover","manual"),this._popover=!0),this._syncPopover(!1),this._startTimer(),queueMicrotask(()=>this._followModal()),this._hiddenObserver=new MutationObserver(()=>{this._followModal()||(this._clearTimer(),this._syncPopover(!0),this._startTimer())}),this._hiddenObserver.observe(this,{attributes:!0,attributeFilter:["hidden"]})}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener("pointerenter",this._onPointerEnter),this.removeEventListener("pointerleave",this._onPointerLeave),this.removeEventListener("focusin",this._onFocusIn),this.removeEventListener("focusout",this._onFocusOut),this.removeEventListener("keydown",this._onKeyDown),this._clearTimer(),this._hiddenObserver&&(this._hiddenObserver.disconnect(),this._hiddenObserver=null),queueMicrotask(()=>this._returnIfLost())}updated(o){o.has("autoClose")&&(this._clearTimer(),this._startTimer())}_carryErrorStrings(){X===null&&pe.some(o=>this.hasAttribute(o))&&(X=pe.map(o=>[o,this.getAttribute(o)]));for(const[o,n]of X??[])n!==null&&!this.hasAttribute(o)&&this.setAttribute(o,n)}_syncPopover(o){if(!(!this._popover||!this.isConnected))try{const n=this.matches(":popover-open");if(this.hasAttribute("hidden")){n&&this.hidePopover();return}n&&o&&this.hidePopover(),(!n||o)&&this.showPopover()}catch{this._popover=!1,this.removeAttribute("popover")}}_followModal(){if(!this._popover||!this.isConnected||this.hasAttribute("hidden"))return!1;const o=this.ownerDocument;if(Q(o)!==this)return!1;const n=Ne(o);if(!n||n.contains(this))return!1;if(!Be(o)){const r=o.createComment(" hyperion-notification ");this.closest("dialog")?o.body.append(r):this.before(r),B.set(o,r)}return He(this,n),!0}_returnIfLost(){if(this.isConnected)return;const o=this.ownerDocument;!B.has(o)||Q(o)||Fe(this)}_startTimer(){this.hasAttribute("hidden")||!this.autoClose||this.autoClose<=0||(this._remaining=this.autoClose,!(this._hovered||this._focused)&&this._schedule(this._remaining))}_schedule(o){this._startedAt=Date.now(),this._timer=setTimeout(()=>this._dismiss(),o)}_pauseTimer(){if(!this._timer)return;const o=Date.now()-this._startedAt;this._remaining=Math.max(this._remaining-o,st),clearTimeout(this._timer),this._timer=null}_resumeTimer(){this._timer||this._hovered||this._focused||this.hasAttribute("hidden")||!this.autoClose||this.autoClose<=0||this._schedule(this._remaining||this.autoClose)}_clearTimer(){this._timer&&(clearTimeout(this._timer),this._timer=null),this._remaining=0}dismiss(){this._dismiss()}show({tone:o,text:n,autoClose:r}={}){const i=String(n??"").trim();if(i==="")return;const s=lt.includes(o)?o:"error";let c;r===!1?c=0:typeof r=="number"&&r>=0?c=r:c=s==="success"?rt:it;const h=this.ownerDocument.createElement("p");h.className="font-medium",h.textContent=i,this.replaceChildren(h),this.setAttribute("role",s==="error"?"alert":"status"),this.setAttribute("aria-live",s==="error"?"assertive":"polite"),this.setAttribute("data-tone",s),this.setAttribute("auto-close",String(c)),this.hidden=!0,this.hidden=!1}render(){const o=ct[this.tone];return P`
            <div class="row">
                ${o?P`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${o}</svg>`:v}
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
        `}};T(N,"properties",{autoClose:{type:Number,attribute:"auto-close"},closeLabel:{type:String,attribute:"close-label"},tone:{type:String,attribute:"data-tone"}}),T(N,"styles",[se`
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
    `,qe]);let te=N;const be="hyperion-notification";var Ae;const mt=((Ae=window.hyperion)==null?void 0:Ae.define)??((t,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([t,e]));var K,Te;(Te=(K=window.hyperion)==null?void 0:K.isClaimed)!=null&&Te.call(K,be)||mt(be,te);const Wt=Object.freeze(Object.defineProperty({__proto__:null},Symbol.toStringTag,{value:"Module"})),bt="(prefers-reduced-motion: reduce)";function gt(){return typeof matchMedia=="function"&&matchMedia(bt).matches===!0}function Qt(){return gt()?"auto":"smooth"}const wt=["p","br","strong","em","b","i","u","ul","ol","li","a","span","div","h1","h2","h3","h4","h5","h6"],yt=["div","span","b","strong","i","em","u","a"],_t={tags:yt,linkAttributes:["href"],linkProtocols:["http:","https:"]},vt=["href","title","rel","target"],kt=["http:","https:","mailto:","tel:"],Ue=new Set(["script","style","template","noscript","iframe","object","embed","svg","math","textarea","title","head"]);function je(t){const e=new DOMParser().parseFromString(`<div>${t}</div>`,"text/html");return{doc:e,root:e.body.firstElementChild}}function Et(t,e){try{return e.has(new URL(t,window.location.origin).protocol)}catch{return!1}}function St(t,e,o){for(const s of Array.from(t.attributes)){const c=s.name.toLowerCase();o.linkAttributes.has(c)&&e.setAttribute(c,s.value)}const n=e.getAttribute("href")??"";n&&!Et(n.trim(),o.linkProtocols)&&e.removeAttribute("href");const r=e.getAttribute("target");r!==null&&r!=="_blank"&&e.removeAttribute("target");const i=e.getAttribute("href")??"";(/^https?:/i.test(i)||e.getAttribute("target")==="_blank")&&e.setAttribute("rel","noopener noreferrer")}function oe(t,e,o,n){e.childNodes.forEach(r=>{if(r.nodeType===3){o.appendChild(t.createTextNode(r.textContent??""));return}if(r.nodeType!==1)return;const i=r,s=i.tagName.toLowerCase();if(Ue.has(s))return;if(!n.tags.has(s)){oe(t,i,o,n);return}const c=t.createElement(s);s==="a"&&St(i,c,n),oe(t,i,c,n),o.appendChild(c)})}function xt(t,e={}){const{doc:o,root:n}=je(String(t??""));if(!n)return"";const r=o.createElement("div");return oe(o,n,r,{tags:new Set(e.tags??wt),linkAttributes:new Set(e.linkAttributes??vt),linkProtocols:new Set(e.linkProtocols??kt)}),r.innerHTML}function At(t){return xt(t,_t)}function Gt(t){const{doc:e,root:o}=je(String(t??""));return o?(o.querySelectorAll(Array.from(Ue).join(",")).forEach(n=>n.remove()),o.querySelectorAll("br").forEach(n=>n.replaceWith(e.createTextNode(", "))),(o.textContent??"").replace(/\s+/g," ").replace(/ ,/g,",").trim()):""}const ne="mage-messages",ge={success:"border-success/40 bg-success/10 text-success-strong",error:"border-error/40 bg-error/10 text-error-strong",warning:"border-warning/40 bg-warning/10 text-warning-strong",notice:"border-info/40 bg-info/10 text-info"};function Tt(){for(const t of document.cookie.split(";")){const e=t.trim();if(e.indexOf(ne+"=")===0)try{const o=JSON.parse(decodeURIComponent(e.substring(ne.length+1)));return Array.isArray(o)?o:[]}catch{return[]}}return[]}function Lt(){document.cookie=`${ne}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`}function Ct(t){var o;const e=(o=t==null?void 0:t.detail)==null?void 0:o.xhr;return!e||typeof e.getResponseHeader!="function"?!1:["HX-Redirect","HX-Location","HX-Refresh"].some(n=>!!e.getResponseHeader(n))}class Ot extends G{createRenderRoot(){return this}render(){return v}connectedCallback(){super.connectedCallback(),this._onRequestFinished=e=>{Ct(e)||this._renderCookieMessages()},document.addEventListener("htmx:afterRequest",this._onRequestFinished),this._renderCookieMessages()}disconnectedCallback(){super.disconnectedCallback(),document.removeEventListener("htmx:afterRequest",this._onRequestFinished)}_renderCookieMessages(){const e=Tt();if(e.length===0)return;Lt();let o=0;for(const n of e){if(!n||typeof n.text!="string")continue;const r=At(n.text);if(r.trim()==="")continue;const i=typeof n.type=="string"&&ge[n.type]?n.type:"notice",s=document.createElement("div");s.setAttribute("role","alert"),s.setAttribute("data-tone",i),s.className=`my-3 rounded-lg border px-4 py-3 text-sm ${ge[i]}`,s.innerHTML=r,this.appendChild(s),o+=1}o>0&&this.scrollIntoView({block:"nearest"})}}const we="hyperion-messages";var Le;const Mt=((Le=window.hyperion)==null?void 0:Le.define)??((t,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([t,e]));var W,Ce;(Ce=(W=window.hyperion)==null?void 0:W.isClaimed)!=null&&Ce.call(W,we)||Mt(we,Ot);const Xt=Object.freeze(Object.defineProperty({__proto__:null},Symbol.toStringTag,{value:"Module"}));class Yt extends G{createRenderRoot(){return this}}const _="is-open",C="is-closed",O="[data-hyperion-topmenu]",ze=`${O} > li`,Ke="[data-hyperion-submenu]",J="data-hyperion-hover-intent",ye="data-hyperion-current-branch",Rt=":scope > a[href], :scope > div:not([data-hyperion-mega-panel]) > a[href]",Dt=":scope > [data-hyperion-submenu] > li > a[href][data-hyperion-shop-all]",$t=t=>t.querySelector(Rt)??t.querySelector(Dt),j=new WeakMap,re=t=>t.closest("hyperion-dropdown")!==null;function _e(t){var o;const e=(o=t==null?void 0:t.closest)==null?void 0:o.call(t,ze);return!e||re(e)||!e.querySelector(`:scope > ${Ke}`)?null:e}function ve(t){const e=t.split("/").filter(Boolean);return e.length&&(e[e.length-1]=e[e.length-1].replace(/\.[a-z0-9]+$/i,"")),e}const ke=t=>t.replace(/\/+$/,"")||"/";function We(t=document,e=window.location){const o=ke(e.pathname),n=ve(e.pathname);for(const r of t.querySelectorAll(O)){const i=[...r.children].map(u=>u.localName==="li"?$t(u):null).filter(Boolean);let s=null,c=null,h=0;for(const u of i){u.getAttribute("aria-current")==="page"&&u.removeAttribute("aria-current"),u.removeAttribute(ye);let m;try{m=new URL(u.getAttribute("href"),e.href)}catch{continue}if(m.origin!==e.origin)continue;if(ke(m.pathname)===o){s??(s=u);continue}const p=ve(m.pathname);p.length===0||p.length>=n.length||p.every((x,A)=>x===n[A])&&p.length>h&&(c=u,h=p.length)}s?s.setAttribute("aria-current","page"):c==null||c.setAttribute(ye,"")}}function It(t=document,{delay:e=250,switchDelay:o=100}={}){if(j.has(t))return j.get(t);const n=new Map;let r=null,i=null,s=null;const c=a=>{clearTimeout(n.get(a)),n.delete(a)},h=()=>{clearTimeout(r),r=null,i=null},u=()=>[...t.querySelectorAll(`${ze}.${_}`)],m=a=>{h(),c(a);for(const l of u())l!==a&&(c(l),l.classList.remove(_));a.classList.add(_)},p=a=>{c(a),n.set(a,setTimeout(()=>{n.delete(a),a.classList.remove(_)},e))},x=()=>{for(const a of t.querySelectorAll(O))re(a)||a.setAttribute(J,"")},A=a=>{var f,y,$;const l=_e(a.target);if(l&&l===s||(($=(y=(f=a.target).closest)==null?void 0:y.call(f,`${O} li.${C}`))==null||$.classList.remove(C),!l))return;c(l),u().filter(H=>H!==l).length===0?m(l):i!==l&&(h(),i=l,r=setTimeout(()=>m(l),o))},R=a=>{const l=_e(a.target);if(!l)return;const d=a.relatedTarget;d&&l.contains(d)||(s===l&&(s=null),i===l&&h(),l.classList.contains(_)&&p(l))},F=a=>a.querySelector(":scope > a, :scope > div:not([data-hyperion-mega-panel]) a"),k=a=>{var $,H;if(a.key!=="Escape"||a.defaultPrevented)return;const l=a.target;if(!(l instanceof Element)||l.closest("hyperion-dropdown"))return;const d=l.closest(O)?l.closest(Ke):null,f=($=d==null?void 0:d.parentElement)==null?void 0:$.closest("li");if(d&&f){a.preventDefault(),f.classList.add(C),f.classList.contains(_)&&(c(f),f.classList.remove(_)),(H=F(f))==null||H.focus();return}const y=u().filter(E=>!re(E));if(y.length!==0){a.preventDefault(),h();for(const E of y)c(E),E.classList.remove(_),E.contains(document.activeElement)&&E.classList.add(C),s=E}},g=a=>{var f,y;const l=(y=(f=a.target).closest)==null?void 0:y.call(f,`${O} li.${C}`);if(!l)return;const d=a.relatedTarget;d&&l.contains(d)||l.classList.remove(C)},b=()=>{x(),We(t)};t.addEventListener("mouseover",A),t.addEventListener("mouseout",R),t.addEventListener("keydown",k),t.addEventListener("focusout",g),t.addEventListener("htmx:afterSwap",b),b();const D=()=>{t.removeEventListener("mouseover",A),t.removeEventListener("mouseout",R),t.removeEventListener("keydown",k),t.removeEventListener("focusout",g),t.removeEventListener("htmx:afterSwap",b);for(const a of n.values())clearTimeout(a);n.clear(),h();for(const a of t.querySelectorAll(`[${J}]`))a.removeAttribute(J);j.delete(t)};return j.set(t,D),D}const Jt=Object.freeze(Object.defineProperty({__proto__:null,installMegaHover:It,markCurrentItem:We},Symbol.toStringTag,{value:"Module"})),V="data-hyperion-header-hidden",Pt="[data-hyperion-header-autohide]",qt=".page-header",Nt="(max-width: 1023.98px)",Bt="(prefers-reduced-motion: reduce)",Ft=64,ie='hyperion-dropdown[placement="drawer"][open], hyperion-mini-cart[open], [data-hyperion-search-panel]:not([hidden])';let I=null;const Ee=t=>typeof window.matchMedia=="function"?window.matchMedia(t):null;function Ht(t=document){var D,a;if(I)return I;const e=t.querySelector(Pt);if(!e)return()=>{};const o=e.closest(qt)??e,n=t.documentElement,r=Ee(Nt),i=Ee(Bt);let s=window.scrollY,c=0,h=!1,u=0;const m=()=>n.hasAttribute(V),p=()=>n.removeAttribute(V),x=()=>r&&!r.matches||(i==null?void 0:i.matches)===!0||t.body.hasAttribute("data-hyperion-scroll-locked")||o.querySelector(ie)!==null||t.querySelector("dialog[open]")!==null||o.contains(t.activeElement),A=()=>{h=!1;const l=Math.max(0,window.scrollY),d=l-s;if(s=l,d!==0){if(x()){c=0,p();return}c=c>0==d>0?c+d:d,l<=o.offsetHeight?p():c>Ft&&!m()?n.setAttribute(V,""):c<=-8&&m()&&p()}},R=()=>{h||(h=!0,u=requestAnimationFrame(A))},F=()=>p(),k=()=>{x()&&p()},g=typeof MutationObserver=="function"?new MutationObserver(()=>{t.body.hasAttribute("data-hyperion-scroll-locked")&&p()}):null,b=typeof MutationObserver=="function"?new MutationObserver(()=>{m()&&o.querySelector(ie)!==null&&p()}):null;return window.addEventListener("scroll",R,{passive:!0}),o.addEventListener("focusin",F),(D=r==null?void 0:r.addEventListener)==null||D.call(r,"change",k),(a=i==null?void 0:i.addEventListener)==null||a.call(i,"change",k),g==null||g.observe(t.body,{attributes:!0,attributeFilter:["data-hyperion-scroll-locked"]}),b==null||b.observe(o,{attributes:!0,subtree:!0,attributeFilter:["open","hidden"]}),I=()=>{var l,d;window.removeEventListener("scroll",R),o.removeEventListener("focusin",F),(l=r==null?void 0:r.removeEventListener)==null||l.call(r,"change",k),(d=i==null?void 0:i.removeEventListener)==null||d.call(i,"change",k),g==null||g.disconnect(),b==null||b.disconnect(),h&&cancelAnimationFrame(u),p(),I=null},I}const Vt=Object.freeze(Object.defineProperty({__proto__:null,OPEN_PANELS:ie,installHeaderScroll:Ht},Symbol.toStringTag,{value:"Module"}));export{Yt as H,Qt as a,zt as b,Kt as c,Pe as d,Wt as e,Xt as f,Vt as g,Gt as h,Re as l,Jt as m,gt as p,qe as r,Z as s,Xe as t,De as u};
//# sourceMappingURL=header.D_ogN3qQ.js.map
