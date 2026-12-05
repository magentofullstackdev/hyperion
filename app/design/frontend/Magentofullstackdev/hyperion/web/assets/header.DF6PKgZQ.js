var ht=Object.defineProperty;var pt=(t,e,o)=>e in t?ht(t,e,{enumerable:!0,configurable:!0,writable:!0,value:o}):t[e]=o;var D=(t,e,o)=>pt(t,typeof e!="symbol"?e+"":e,o);import{i as we,a as oe,b as j,A as x,w as X}from"./entry.BCeqiIZP.js";const Se=["a[href]","button:not([disabled])",'input:not([disabled]):not([type="hidden"])',"select:not([disabled])","textarea:not([disabled])","summary",'[tabindex]:not([tabindex="-1"])'].join(", ");function xe(t){return t.hidden||t.hasAttribute("inert")||t.getAttribute("aria-hidden")==="true"}function Ge(t){const e=[],o=n=>{for(const r of n.children??[]){if(r.localName==="slot"){const s=r.assignedElements({flatten:!0}).filter(l=>r.name||!l.getAttribute("slot"));for(const l of s)xe(l)||(l.matches(Se)&&e.push(l),o(l));continue}xe(r)||(r.matches(Se)&&e.push(r),o(r.shadowRoot??r))}};return o(t),e}function We(t=document){var o;let e=t.activeElement;for(;(o=e==null?void 0:e.shadowRoot)!=null&&o.activeElement;)e=e.shadowRoot.activeElement;return e}function ft(t,e){if(t.key!=="Tab")return!1;const o=Ge(e);if(o.length===0)return t.preventDefault(),!0;const n=o[0],r=o[o.length-1],s=We(),l=o.includes(s);return t.shiftKey?(!l||s===n)&&(t.preventDefault(),r.focus()):(!l||s===r)&&(t.preventDefault(),n.focus()),!0}function mt(t){if(t.localName==="textarea"||t.isContentEditable)return!0;if(t.localName!=="input")return!1;const e=(t.getAttribute("type")||"text").toLowerCase();return!["button","checkbox","radio","submit","reset","file","range","color","image"].includes(e)}function bt(t,{avoidTextEntry:e=!1}={}){const o=Ge(t),n=(e?o.find(r=>!mt(r)):void 0)??o[0];return n?(n.focus({preventScroll:!0}),!0):!1}let I=0,k=null;const Ae=()=>document.documentElement.getBoundingClientRect().width;function Qe(){if(I++,I>1)return;const t=document.body;k={overflow:t.style.overflow,paddingRight:t.style.paddingRight};const e=Ae();t.style.overflow="hidden";const o=Ae()-e;if(o>0){const n=parseFloat(getComputedStyle(t).paddingRight)||0;t.style.paddingRight=`${n+o}px`}t.setAttribute("data-hyperion-scroll-locked","")}function Xe(){if(I===0||(I--,I>0))return;const t=document.body;t.style.overflow=(k==null?void 0:k.overflow)??"",t.style.paddingRight=(k==null?void 0:k.paddingRight)??"",t.removeAttribute("data-hyperion-scroll-locked"),k=null}const Te="hyperion-notification, #hyperion-notification, hyperion-confirm, dialog[open]";let O=[],K=new Set,$=null;const gt=t=>t.parentElement??(t.parentNode instanceof ShadowRoot?t.parentNode.host:null),wt=t=>t.matches(Te)||t.querySelector(Te)!==null;function yt(t){var r;const e=new Set,o=((r=t==null?void 0:t.ownerDocument)==null?void 0:r.body)??document.body;let n=t;for(;n&&n!==o&&n!==document.documentElement;){const s=gt(n);if(!s)break;for(const l of s.children)l!==n&&!wt(l)&&e.add(l);n=s}return e}function Ye(){const t=O[O.length-1],e=t?yt(t):new Set;for(const n of K)e.has(n)||n.removeAttribute("inert");const o=new Set;for(const n of e)K.has(n)?o.add(n):n.hasAttribute("inert")||(n.setAttribute("inert",""),o.add(n));K=o}function Je(t){t&&!$&&typeof MutationObserver=="function"?($=new MutationObserver(e=>{e.some(o=>o.target.localName==="dialog")&&Ye()}),$.observe(document.documentElement,{subtree:!0,attributes:!0,attributeFilter:["open"]})):!t&&$&&($.disconnect(),$=null)}function le(t,e){if(t)O.push(e);else{const o=O.lastIndexOf(e);if(o===-1)return;O.splice(o,1)}Ye(),Je(O.length>0)}function _t(){I=0,k=null;for(const t of K)t.removeAttribute("inert");O=[],K=new Set,Je(!1)}function Ve(t=document){for(const e of t.querySelectorAll("hyperion-notification:not([hidden])"))typeof e.dismiss=="function"?e.dismiss():e.setAttribute("hidden","")}const lo=Object.freeze(Object.defineProperty({__proto__:null,dismissAllNotifications:Ve,lockBodyScroll:Qe,resetScrollLock:_t,setPageInert:le,unlockBodyScroll:Xe},Symbol.toStringTag,{value:"Module"})),Ze=we`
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
`,Le={sm:"(max-width: 639.98px)",md:"(max-width: 767.98px)",lg:"(max-width: 1023.98px)",xl:"(max-width: 1279.98px)"};class ce extends oe{constructor(){super(),this.label="",this.menuLabel="",this.closeLabel="Close",this.placement="inline",this.drawerBelow="",this._open=!1,this._below=!0,this._locked=!1,this._returnTo=null,this._media=null,this._watchedQuery=void 0,this._onOutsideClick=this._onOutsideClick.bind(this),this._onFocusOut=this._onFocusOut.bind(this),this._onMediaChange=this._onMediaChange.bind(this)}connectedCallback(){super.connectedCallback(),document.addEventListener("click",this._onOutsideClick),this.addEventListener("focusout",this._onFocusOut),this._watchBreakpoint()}disconnectedCallback(){super.disconnectedCallback(),document.removeEventListener("click",this._onOutsideClick),this.removeEventListener("focusout",this._onFocusOut),this._unwatchBreakpoint(),this._release(),this._open&&(this._open=!1,this.removeAttribute("open"))}willUpdate(e){e.has("drawerBelow")&&this.isConnected&&this._watchedQuery!==(Le[this.drawerBelow]??null)&&this._watchBreakpoint()}updated(e){var o;e.has("_open")&&((o=this.querySelector('[slot="trigger"]'))==null||o.setAttribute("aria-expanded",String(this._open)),this._open?(this.setAttribute("open",""),this._isDrawer()&&(this._hold(),Ve(),requestAnimationFrame(()=>{var r,s,l;if(!this._open)return;const n=(r=this.shadowRoot)==null?void 0:r.querySelector('[part="body"]');n&&bt(n,{avoidTextEntry:!0})||(l=(s=this.shadowRoot)==null?void 0:s.querySelector('[part="close"]'))==null||l.focus({preventScroll:!0})}))):(this.removeAttribute("open"),this._release()))}show(){if(this._open||this._isStatic())return;const e=We();this._returnTo=e&&e!==document.body&&!this.contains(e)?e:null,this._setOpen(!0)}close(){this._close()}_hold(){this._locked||(this._locked=!0,Qe(),le(!0,this))}_release(){this._locked&&(this._locked=!1,Xe(),le(!1,this))}_watchBreakpoint(){var o,n;this._unwatchBreakpoint();const e=Le[this.drawerBelow]??null;if(this._watchedQuery=e,!e||typeof window.matchMedia!="function"){this._below=!0;return}this._media=window.matchMedia(e),this._below=this._media.matches===!0,(n=(o=this._media).addEventListener)==null||n.call(o,"change",this._onMediaChange)}_unwatchBreakpoint(){var e,o;(o=(e=this._media)==null?void 0:e.removeEventListener)==null||o.call(e,"change",this._onMediaChange),this._media=null,this._watchedQuery=void 0}_onMediaChange(e){this._below=e.matches===!0,!this._below&&this._open&&this._setOpen(!1)}_opener(){var e;return this.querySelector('[slot="trigger"]')??((e=this.shadowRoot)==null?void 0:e.querySelector('[part="trigger"]'))}_hasTrigger(){return this.querySelector('[slot="trigger"]')!==null||!this.drawerBelow}_isDrawer(){return this.placement==="drawer"&&!this._isStatic()}_isStatic(){return!!this.drawerBelow&&!this._below}_setOpen(e){this._open!==e&&(this._open=e,e||this._release(),this._emitToggle())}_toggle(){this._isStatic()||(this._returnTo=null,this._setOpen(!this._open))}_close(){if(!this._open)return;const e=this._hasTrigger()?this._opener():this._returnTo;this._returnTo=null,this._setOpen(!1),e!=null&&e.isConnected&&e.focus({preventScroll:!0})}_emitToggle(){const e={open:this._open};this.dispatchEvent(new CustomEvent("hyperion-dropdown-toggle",{bubbles:!0,composed:!0,detail:e})),this.dispatchEvent(new CustomEvent(this._open?"hyperion-dropdown-open":"hyperion-dropdown-close",{bubbles:!0,composed:!0,detail:e}))}_onOutsideClick(e){!this._open||this._isDrawer()||e.composedPath().includes(this)||this._setOpen(!1)}_onFocusOut(e){var n;if(!this._open||this._isDrawer())return;const o=e.relatedTarget;o instanceof Node&&!this.contains(o)&&!((n=this.shadowRoot)!=null&&n.contains(o))&&this._setOpen(!1)}_onBackdropClick(){this._close()}_onTriggerKey(e){switch(e.key){case"Enter":case" ":e.preventDefault(),this._toggle(),this._open&&!this._isDrawer()&&this.updateComplete.then(()=>this._focusFirstItem());break;case"ArrowDown":e.preventDefault(),this._setOpen(!0),this.updateComplete.then(()=>this._focusFirstItem());break;case"Escape":this._close();break}}_onPanelKey(e){if(e.key==="Tab"&&this._isDrawer()&&this._open){ft(e,e.currentTarget);return}switch(e.key){case"Escape":this._close();break;case"ArrowDown":e.preventDefault(),this._focusNextItem(1);break;case"ArrowUp":e.preventDefault(),this._focusNextItem(-1);break}}_getMenuItems(){const e=this.shadowRoot.querySelector("slot:not([name])");return e?e.assignedElements({flatten:!0}).flatMap(o=>o.matches('[role="menuitem"], a, button')?[o]:[...o.querySelectorAll('[role="menuitem"], a, button')]):[]}_focusFirstItem(){var o;(o=this._getMenuItems()[0])==null||o.focus({preventScroll:!0})}_focusNextItem(e){var l;const o=this._getMenuItems();if(!o.length)return;const n=document.activeElement,s=(o.indexOf(n)+e+o.length)%o.length;(l=o[s])==null||l.focus({preventScroll:!0})}_renderHeader(){return j`
            <div part="header">
                <h2 part="title">${this.menuLabel}</h2>
                <button part="close" type="button" aria-label="${this.closeLabel||"Close"}" @click=${this._close}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M6 18L18 6M6 6l12 12"></path>
                    </svg>
                </button>
            </div>
        `}render(){if(this._isStatic())return j`<slot></slot>`;const e=this._isDrawer();return j`
            <slot name="trigger" @click=${this._toggle} @keydown=${this._onTriggerKey}></slot>
            <button
                part="trigger"
                aria-haspopup="${e?"dialog":x}"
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
                role="${e?"dialog":x}"
                aria-modal="${e?"true":x}"
                aria-label="${e?this.menuLabel||x:x}"
                aria-hidden="${!this._open}"
                ?hidden=${!this._open}
                ?inert=${!this._open}
                @keydown=${this._onPanelKey}
            >
                ${e?this._renderHeader():x}
                <div part="body"><slot></slot></div>
            </div>
        `}}D(ce,"properties",{label:{type:String,reflect:!0},menuLabel:{type:String,attribute:"menu-label",reflect:!0},closeLabel:{type:String,attribute:"close-label"},placement:{type:String,reflect:!0},drawerBelow:{type:String,attribute:"drawer-below",reflect:!0},_open:{state:!0},_below:{state:!0}}),D(ce,"styles",[we`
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
    `,Ze]);const Ce="hyperion-dropdown";var Be;const vt=((Be=window.hyperion)==null?void 0:Be.define)??((t,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([t,e]));var V,He;(He=(V=window.hyperion)==null?void 0:V.isClaimed)!=null&&He.call(V,Ce)||vt(Ce,ce);const co=Object.freeze(Object.defineProperty({__proto__:null},Symbol.toStringTag,{value:"Module"})),kt=6e3,Et=3500,St=8e3,xt=1e3,At=1200,Tt=["success","error","warning","info"],Oe=["data-error-generic","data-error-network","data-error-status","data-error-rate-limit"],Lt={success:X`<circle cx="12" cy="12" r="9"></circle><path d="M8 12.5l2.75 2.75L16 10"></path>`,error:X`<circle cx="12" cy="12" r="9"></circle><path d="M9 9l6 6M15 9l-6 6"></path>`,warning:X`<path d="M12 3.75 2.75 20h18.5L12 3.75z"></path><path d="M12 10v4.25M12 17.25h.01"></path>`,info:X`<circle cx="12" cy="12" r="9"></circle><path d="M12 11v5.25M12 7.75h.01"></path>`},Ct=()=>typeof HTMLElement<"u"&&typeof HTMLElement.prototype.showPopover=="function",te=t=>t.getElementById("hyperion-notification")??t.querySelector("hyperion-notification[data-hyperion-notification]");let re=null;const Me=new WeakSet,ie=new WeakMap,G=new WeakMap,Re=new WeakSet;function et(t){let e;try{e=[...t.querySelectorAll("dialog[open]")].filter(r=>r.matches(":modal"))}catch{return null}const o=e.filter(r=>!e.some(s=>s!==r&&r.contains(s))),n=t.activeElement;return o.find(r=>n&&r.contains(n))??o.at(-1)??null}function tt(t){const e=G.get(t);return e!=null&&e.isConnected?e:(G.delete(t),null)}function ot(t){var n;const e=t.ownerDocument,o=tt(e);G.delete(e),o?o.replaceWith(t):(n=e.body)==null||n.append(t)}function Ot(t){const e=t.currentTarget,o=te(e.ownerDocument);if(!o||!e.contains(o))return;const n=et(e.ownerDocument);n&&!o.hidden&&o.hasAttribute("popover")?nt(o,n):ot(o)}function nt(t,e){Re.has(e)||(Re.add(e),e.addEventListener("close",Ot)),e.append(t)}function Mt(t){const e=t.currentTarget,o=te(e);o&&typeof o.show=="function"&&o.show(t.detail??{})}function Rt(t){clearTimeout(ie.get(t)),t.setAttribute("data-hyperion-added",""),ie.set(t,setTimeout(()=>{ie.delete(t),t.removeAttribute("data-hyperion-added")},At))}function Dt(t){const e=t.target;if(!(e instanceof Element))return;const o=e.closest("form")??e.form??null;if(!o)return;const n=new Set(o.querySelectorAll('button[type="submit"], button[data-hyperion-atc]'));if(o.id)for(const r of o.ownerDocument.querySelectorAll("button[form]"))r.getAttribute("form")===o.id&&n.add(r);n.forEach(Rt)}const z=class z extends oe{constructor(){super();D(this,"_dismiss",()=>{this._clearTimer(),this._hovered=!1,this._focused=!1,this.setAttribute("hidden","")});this.autoClose=kt,this.closeLabel="Dismiss notification",this.tone="",this._timer=null,this._remaining=0,this._startedAt=0,this._hovered=!1,this._focused=!1,this._popover=!1,this._onPointerEnter=()=>{this._hovered=!0,this._pauseTimer()},this._onPointerLeave=()=>{this._hovered=!1,this._resumeTimer()},this._onFocusIn=()=>{this._focused=!0,this._pauseTimer()},this._onFocusOut=o=>{const n=o.relatedTarget;n&&typeof this.contains=="function"&&this.contains(n)||(this._focused=!1,this._resumeTimer())},this._onKeyDown=o=>{o.key==="Escape"&&this._dismiss()}}static install(o){!o||Me.has(o)||(Me.add(o),o.addEventListener("hyperion:notify",Mt),o.addEventListener("hyperion:cart-added",Dt))}connectedCallback(){super.connectedCallback(),z.install(this.ownerDocument),this._carryErrorStrings(),this.addEventListener("pointerenter",this._onPointerEnter),this.addEventListener("pointerleave",this._onPointerLeave),this.addEventListener("focusin",this._onFocusIn),this.addEventListener("focusout",this._onFocusOut),this.addEventListener("keydown",this._onKeyDown),Ct()&&(this.hasAttribute("popover")||this.setAttribute("popover","manual"),this._popover=!0),this._syncPopover(!1),this._startTimer(),queueMicrotask(()=>this._followModal()),this._hiddenObserver=new MutationObserver(()=>{this._followModal()||(this._clearTimer(),this._syncPopover(!0),this._startTimer())}),this._hiddenObserver.observe(this,{attributes:!0,attributeFilter:["hidden"]})}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener("pointerenter",this._onPointerEnter),this.removeEventListener("pointerleave",this._onPointerLeave),this.removeEventListener("focusin",this._onFocusIn),this.removeEventListener("focusout",this._onFocusOut),this.removeEventListener("keydown",this._onKeyDown),this._clearTimer(),this._hiddenObserver&&(this._hiddenObserver.disconnect(),this._hiddenObserver=null),queueMicrotask(()=>this._returnIfLost())}updated(o){o.has("autoClose")&&(this._clearTimer(),this._startTimer())}_carryErrorStrings(){re===null&&Oe.some(o=>this.hasAttribute(o))&&(re=Oe.map(o=>[o,this.getAttribute(o)]));for(const[o,n]of re??[])n!==null&&!this.hasAttribute(o)&&this.setAttribute(o,n)}_syncPopover(o){if(!(!this._popover||!this.isConnected))try{const n=this.matches(":popover-open");if(this.hasAttribute("hidden")){n&&this.hidePopover();return}n&&o&&this.hidePopover(),(!n||o)&&this.showPopover()}catch{this._popover=!1,this.removeAttribute("popover")}}_followModal(){if(!this._popover||!this.isConnected||this.hasAttribute("hidden"))return!1;const o=this.ownerDocument;if(te(o)!==this)return!1;const n=et(o);if(!n||n.contains(this))return!1;if(!tt(o)){const r=o.createComment(" hyperion-notification ");this.closest("dialog")?o.body.append(r):this.before(r),G.set(o,r)}return nt(this,n),!0}_returnIfLost(){if(this.isConnected)return;const o=this.ownerDocument;!G.has(o)||te(o)||ot(this)}_startTimer(){this.hasAttribute("hidden")||!this.autoClose||this.autoClose<=0||(this._remaining=this.autoClose,!(this._hovered||this._focused)&&this._schedule(this._remaining))}_schedule(o){this._startedAt=Date.now(),this._timer=setTimeout(()=>this._dismiss(),o)}_pauseTimer(){if(!this._timer)return;const o=Date.now()-this._startedAt;this._remaining=Math.max(this._remaining-o,xt),clearTimeout(this._timer),this._timer=null}_resumeTimer(){this._timer||this._hovered||this._focused||this.hasAttribute("hidden")||!this.autoClose||this.autoClose<=0||this._schedule(this._remaining||this.autoClose)}_clearTimer(){this._timer&&(clearTimeout(this._timer),this._timer=null),this._remaining=0}dismiss(){this._dismiss()}show({tone:o,text:n,autoClose:r}={}){const s=String(n??"").trim();if(s==="")return;const l=Tt.includes(o)?o:"error";let d;r===!1?d=0:typeof r=="number"&&r>=0?d=r:d=l==="success"?Et:St;const m=this.ownerDocument.createElement("p");m.className="font-medium",m.textContent=s,this.replaceChildren(m),this.setAttribute("role",l==="error"?"alert":"status"),this.setAttribute("aria-live",l==="error"?"assertive":"polite"),this.setAttribute("data-tone",l),this.setAttribute("auto-close",String(d)),this.hidden=!0,this.hidden=!1}render(){const o=Lt[this.tone];return j`
            <div class="row">
                ${o?j`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${o}</svg>`:x}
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
        `}};D(z,"properties",{autoClose:{type:Number,attribute:"auto-close"},closeLabel:{type:String,attribute:"close-label"},tone:{type:String,attribute:"data-tone"}}),D(z,"styles",[we`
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
    `,Ze]);let de=z;const De="hyperion-notification";var Ue;const $t=((Ue=window.hyperion)==null?void 0:Ue.define)??((t,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([t,e]));var Z,je;(je=(Z=window.hyperion)==null?void 0:Z.isClaimed)!=null&&je.call(Z,De)||$t(De,de);const uo=Object.freeze(Object.defineProperty({__proto__:null},Symbol.toStringTag,{value:"Module"})),Pt="(prefers-reduced-motion: reduce)";function qt(){return typeof matchMedia=="function"&&matchMedia(Pt).matches===!0}function ho(){return qt()?"auto":"smooth"}const It=["p","br","strong","em","b","i","u","ul","ol","li","a","span","div","h1","h2","h3","h4","h5","h6"],Nt=["div","span","b","strong","i","em","u","a"],Ft={tags:Nt,linkAttributes:["href"],linkProtocols:["http:","https:"]},Bt=["href","title","rel","target"],Ht=["http:","https:","mailto:","tel:"],rt=new Set(["script","style","template","noscript","iframe","object","embed","svg","math","textarea","title","head"]);function it(t){const e=new DOMParser().parseFromString(`<div>${t}</div>`,"text/html");return{doc:e,root:e.body.firstElementChild}}function Ut(t,e){try{return e.has(new URL(t,window.location.origin).protocol)}catch{return!1}}function jt(t,e,o){for(const l of Array.from(t.attributes)){const d=l.name.toLowerCase();o.linkAttributes.has(d)&&e.setAttribute(d,l.value)}const n=e.getAttribute("href")??"";n&&!Ut(n.trim(),o.linkProtocols)&&e.removeAttribute("href");const r=e.getAttribute("target");r!==null&&r!=="_blank"&&e.removeAttribute("target");const s=e.getAttribute("href")??"";(/^https?:/i.test(s)||e.getAttribute("target")==="_blank")&&e.setAttribute("rel","noopener noreferrer")}function ue(t,e,o,n){e.childNodes.forEach(r=>{if(r.nodeType===3){o.appendChild(t.createTextNode(r.textContent??""));return}if(r.nodeType!==1)return;const s=r,l=s.tagName.toLowerCase();if(rt.has(l))return;if(!n.tags.has(l)){ue(t,s,o,n);return}const d=t.createElement(l);l==="a"&&jt(s,d,n),ue(t,s,d,n),o.appendChild(d)})}function Kt(t,e={}){const{doc:o,root:n}=it(String(t??""));if(!n)return"";const r=o.createElement("div");return ue(o,n,r,{tags:new Set(e.tags??It),linkAttributes:new Set(e.linkAttributes??Bt),linkProtocols:new Set(e.linkProtocols??Ht)}),r.innerHTML}function zt(t){return Kt(t,Ft)}function po(t){const{doc:e,root:o}=it(String(t??""));return o?(o.querySelectorAll(Array.from(rt).join(",")).forEach(n=>n.remove()),o.querySelectorAll("br").forEach(n=>n.replaceWith(e.createTextNode(", "))),(o.textContent??"").replace(/\s+/g," ").replace(/ ,/g,",").trim()):""}const he="mage-messages",$e={success:"border-success/40 bg-success/10 text-success-strong",error:"border-error/40 bg-error/10 text-error-strong",warning:"border-warning/40 bg-warning/10 text-warning-strong",notice:"border-info/40 bg-info/10 text-info"};function Gt(){for(const t of document.cookie.split(";")){const e=t.trim();if(e.indexOf(he+"=")===0)try{const o=JSON.parse(decodeURIComponent(e.substring(he.length+1)));return Array.isArray(o)?o:[]}catch{return[]}}return[]}function Wt(){document.cookie=`${he}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`}function Qt(t){var o;const e=(o=t==null?void 0:t.detail)==null?void 0:o.xhr;return!e||typeof e.getResponseHeader!="function"?!1:["HX-Redirect","HX-Location","HX-Refresh"].some(n=>!!e.getResponseHeader(n))}class Xt extends oe{createRenderRoot(){return this}render(){return x}connectedCallback(){super.connectedCallback(),this._onRequestFinished=e=>{Qt(e)||this._renderCookieMessages()},document.addEventListener("htmx:afterRequest",this._onRequestFinished),this._renderCookieMessages()}disconnectedCallback(){super.disconnectedCallback(),document.removeEventListener("htmx:afterRequest",this._onRequestFinished)}_renderCookieMessages(){const e=Gt();if(e.length===0)return;Wt();let o=0;for(const n of e){if(!n||typeof n.text!="string")continue;const r=zt(n.text);if(r.trim()==="")continue;const s=typeof n.type=="string"&&$e[n.type]?n.type:"notice",l=document.createElement("div");l.setAttribute("role","alert"),l.setAttribute("data-tone",s),l.className=`my-3 rounded-lg border px-4 py-3 text-sm ${$e[s]}`,l.innerHTML=r,this.appendChild(l),o+=1}o>0&&this.scrollIntoView({block:"nearest"})}}const Pe="hyperion-messages";var Ke;const Yt=((Ke=window.hyperion)==null?void 0:Ke.define)??((t,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([t,e]));var ee,ze;(ze=(ee=window.hyperion)==null?void 0:ee.isClaimed)!=null&&ze.call(ee,Pe)||Yt(Pe,Xt);const fo=Object.freeze(Object.defineProperty({__proto__:null},Symbol.toStringTag,{value:"Module"}));class mo extends oe{createRenderRoot(){return this}}const P="is-open",H="is-closed",q="[data-hyperion-topmenu]",pe=`${q} > li`,fe="[data-hyperion-submenu]",st="[data-hyperion-root-toggle]",se="data-hyperion-hover-intent",qe="data-hyperion-current-branch",Jt=":scope > a[href], :scope > div:not([data-hyperion-mega-panel]) > a[href]",Vt=":scope > [data-hyperion-submenu] > li > a[href][data-hyperion-shop-all]",me=t=>t.querySelector(Jt)??t.querySelector(Vt),Y=t=>t.querySelector(`:scope > div > ${st}`),J=new WeakMap,be=t=>t.closest("hyperion-dropdown")!==null;function C(t){var o;const e=(o=t==null?void 0:t.closest)==null?void 0:o.call(t,pe);return!e||be(e)||!e.querySelector(`:scope > ${fe}`)?null:e}function Ie(t){const e=t.split("/").filter(Boolean);return e.length&&(e[e.length-1]=e[e.length-1].replace(/\.[a-z0-9]+$/i,"")),e}const Ne=t=>t.replace(/\/+$/,"")||"/";function at(t=document,e=window.location){const o=Ne(e.pathname),n=Ie(e.pathname);for(const r of t.querySelectorAll(q)){const s=[...r.children].map(h=>h.localName==="li"?me(h):null).filter(Boolean);let l=null,d=null,m=0;for(const h of s){h.getAttribute("aria-current")==="page"&&h.removeAttribute("aria-current"),h.removeAttribute(qe);let b;try{b=new URL(h.getAttribute("href"),e.href)}catch{continue}if(b.origin!==e.origin)continue;if(Ne(b.pathname)===o){l??(l=h);continue}const w=Ie(b.pathname);w.length===0||w.length>=n.length||w.every((y,p)=>y===n[p])&&w.length>m&&(d=h,m=w.length)}l?l.setAttribute("aria-current","page"):d==null||d.setAttribute(qe,"")}}function Zt(t=document,{delay:e=250,switchDelay:o=100}={}){if(J.has(t))return J.get(t);const n=new Map;let r=null,s=null,l=null,d=null;const m=new Set;let h=!1,b=null,w=null;const y=i=>{clearTimeout(n.get(i)),n.delete(i)},p=()=>{clearTimeout(r),r=null,s=null},M=(i,a)=>{var c;i.classList.toggle(P,a),a||m.delete(i),(c=Y(i))==null||c.setAttribute("aria-expanded",a?"true":"false")},A=i=>{y(i),M(i,!1)},N=i=>{d===i&&(l=i),A(i)},T=()=>[...t.querySelectorAll(`${pe}.${P}`)].filter(i=>!be(i)),L=(i,a=!1)=>{p(),y(i);for(const c of T())c!==i&&A(c);M(i,!0),a&&m.add(i)},R=i=>{y(i),n.set(i,setTimeout(()=>{n.delete(i),M(i,!1)},e))},E=()=>{for(const i of t.querySelectorAll(q))be(i)||i.setAttribute(se,"")},_=i=>{h=i.pointerType==="touch"},F=i=>{var u,f,S;if(h)return;const a=C(i.target);if(d=a,a&&a===l||((S=(f=(u=i.target).closest)==null?void 0:f.call(u,`${q} li.${H}`))==null||S.classList.remove(H),!a))return;y(a),T().filter(W=>W!==a).length===0?L(a):s!==a&&(p(),s=a,r=setTimeout(()=>L(a),o))},B=i=>{if(h)return;const a=C(i.target);if(!a)return;const c=i.relatedTarget;c&&a.contains(c)||(d===a&&(d=null),l===a&&(l=null),s===a&&p(),a.classList.contains(P)&&!m.has(a)&&R(a))},g=i=>{var u,f;const a=(f=(u=i.target).closest)==null?void 0:f.call(u,st),c=a?C(a):null;!c||Y(c)!==a||(i.preventDefault(),c.classList.contains(P)?N(c):L(c,!0))},v=i=>{_(i);const a=C(i.target);b=a,clearTimeout(w),w=setTimeout(()=>{b=null},0);for(const c of T())c!==a&&A(c)},dt=i=>i.querySelector(":scope > a, :scope > div:not([data-hyperion-mega-panel]) a"),ut=i=>{var u;if(i.altKey||i.ctrlKey||i.metaKey||i.shiftKey)return;const a=i.target,c=a instanceof Element?C(a):null;!c||a!==me(c)&&a!==Y(c)||(i.preventDefault(),L(c,!0),(u=c.querySelector(`:scope > ${fe} a[href]`))==null||u.focus({preventScroll:!0}))},ye=i=>{var W,ke,Ee;if(i.defaultPrevented)return;if(i.key==="ArrowDown"){ut(i);return}if(i.key!=="Escape")return;const a=i.target;if(!(a instanceof Element)||a.closest("hyperion-dropdown"))return;const c=a.closest(q)?a.closest(fe):null,u=(W=c==null?void 0:c.parentElement)==null?void 0:W.closest("li");if(c&&u&&!u.matches(pe)){i.preventDefault(),u.classList.add(H),(ke=dt(u))==null||ke.focus();return}const f=C(a);if(f!=null&&f.classList.contains(P)){i.preventDefault(),p();const Q=me(f);a!==Q&&((Ee=Y(f)??Q)==null||Ee.focus({preventScroll:!0})),N(f);return}const S=T();if(S.length!==0){i.preventDefault(),p();for(const Q of S)N(Q)}},_e=i=>{var f,S;const a=i.relatedTarget,c=(S=(f=i.target).closest)==null?void 0:S.call(f,`${q} li.${H}`);c&&!(a&&c.contains(a))&&c.classList.remove(H);const u=C(i.target);if(u!=null&&u.classList.contains(P)&&!(a&&u.contains(a))&&!(!a&&b===u)){if(d===u){m.delete(u);return}A(u)}},ne=()=>{E(),at(t)};t.addEventListener("pointerover",_),t.addEventListener("pointerdown",v),t.addEventListener("mouseover",F),t.addEventListener("mouseout",B),t.addEventListener("click",g),t.addEventListener("keydown",ye),t.addEventListener("focusout",_e),t.addEventListener("htmx:afterSwap",ne),ne();const ve=()=>{t.removeEventListener("pointerover",_),t.removeEventListener("pointerdown",v),t.removeEventListener("mouseover",F),t.removeEventListener("mouseout",B),t.removeEventListener("click",g),t.removeEventListener("keydown",ye),t.removeEventListener("focusout",_e),t.removeEventListener("htmx:afterSwap",ne);for(const i of n.values())clearTimeout(i);n.clear(),clearTimeout(w),p();for(const i of t.querySelectorAll(`[${se}]`))i.removeAttribute(se);J.delete(t)};return J.set(t,ve),ve}const bo=Object.freeze(Object.defineProperty({__proto__:null,installMegaHover:Zt,markCurrentItem:at},Symbol.toStringTag,{value:"Module"})),ae="data-hyperion-header-hidden",lt="data-hyperion-header-autohide",eo=`[${lt}]`,to=".page-header",oo="(max-width: 1023.98px)",no="(prefers-reduced-motion: reduce)",ro=64,ge='hyperion-dropdown[placement="drawer"][open], hyperion-mini-cart[open], [data-hyperion-search-panel]:not([hidden])',ct="hyperion-dropdown[open], [data-hyperion-topmenu] > li.is-open";let U=null;const Fe=t=>typeof window.matchMedia=="function"?window.matchMedia(t):null;function io(t=document){var F,B;if(U)return U;const e=t.querySelector(eo);if(!e)return()=>{};const o=e.closest(to)??e,n=t.documentElement,r=Fe(oo),s=Fe(no),l=(e.getAttribute(lt)||"mobile").split(/\s+/),d=()=>l.includes(r&&!r.matches?"desktop":"mobile");let m=window.scrollY,h=0,b=!1,w=0;const y=()=>n.hasAttribute(ae),p=()=>n.removeAttribute(ae),M=()=>{const g=t.activeElement;if(!g||!o.contains(g))return!1;try{return g.matches(":focus-visible")}catch{return!0}},A=()=>!d()||(s==null?void 0:s.matches)===!0||t.body.hasAttribute("data-hyperion-scroll-locked")||o.querySelector(ge)!==null||o.querySelector(ct)!==null||t.querySelector("dialog[open]")!==null||M(),N=()=>{b=!1;const g=Math.max(0,window.scrollY),v=g-m;if(m=g,v!==0){if(A()){h=0,p();return}h=h>0==v>0?h+v:v,g<=o.offsetHeight?p():h>ro&&!y()?n.setAttribute(ae,""):h<=-8&&y()&&p()}},T=()=>{b||(b=!0,w=requestAnimationFrame(N))},L=()=>{M()&&p()},R=()=>{A()&&p()},E=typeof MutationObserver=="function"?new MutationObserver(()=>{t.body.hasAttribute("data-hyperion-scroll-locked")&&p()}):null,_=typeof MutationObserver=="function"?new MutationObserver(()=>{y()&&o.querySelector(ge)!==null&&p()}):null;return window.addEventListener("scroll",T,{passive:!0}),o.addEventListener("focusin",L),(F=r==null?void 0:r.addEventListener)==null||F.call(r,"change",R),(B=s==null?void 0:s.addEventListener)==null||B.call(s,"change",R),E==null||E.observe(t.body,{attributes:!0,attributeFilter:["data-hyperion-scroll-locked"]}),_==null||_.observe(o,{attributes:!0,subtree:!0,attributeFilter:["open","hidden"]}),U=()=>{var g,v;window.removeEventListener("scroll",T),o.removeEventListener("focusin",L),(g=r==null?void 0:r.removeEventListener)==null||g.call(r,"change",R),(v=s==null?void 0:s.removeEventListener)==null||v.call(s,"change",R),E==null||E.disconnect(),_==null||_.disconnect(),b&&cancelAnimationFrame(w),p(),U=null},U}const go=Object.freeze(Object.defineProperty({__proto__:null,OPEN_MENUS:ct,OPEN_PANELS:ge,installHeaderScroll:io},Symbol.toStringTag,{value:"Module"}));export{mo as H,ho as a,lo as b,co as c,Ve as d,uo as e,fo as f,go as g,po as h,Qe as l,bo as m,qt as p,Ze as r,le as s,ft as t,Xe as u};
//# sourceMappingURL=header.DF6PKgZQ.js.map
