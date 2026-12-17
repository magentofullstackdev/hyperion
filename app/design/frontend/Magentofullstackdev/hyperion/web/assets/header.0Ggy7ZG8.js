var Et=Object.defineProperty;var xt=(t,e,n)=>e in t?Et(t,e,{enumerable:!0,configurable:!0,writable:!0,value:n}):t[e]=n;var D=(t,e,n)=>xt(t,typeof e!="symbol"?e+"":e,n);import{i as Ae,a as se,b as j,A as S,w as J}from"./entry.CyG7lzIQ.js";const Te=["a[href]","button:not([disabled])",'input:not([disabled]):not([type="hidden"])',"select:not([disabled])","textarea:not([disabled])","summary",'[tabindex]:not([tabindex="-1"])'].join(", ");function Ie(t){return t.hidden||t.hasAttribute("inert")||t.getAttribute("aria-hidden")==="true"}function rt(t,e=null){const n=[],o=i=>{(i===e||i.matches(Te))&&n.push(i)},r=i=>{for(const a of i.children??[]){if(a.localName==="slot"){const c=a.assignedElements({flatten:!0}).filter(u=>a.name||!u.getAttribute("slot"));for(const u of c)Ie(u)||(o(u),r(u));continue}Ie(a)||(o(a),r(a.shadowRoot??a))}};return r(t),n}function St(t){return rt(t)}function re(t=document){var n;let e=t.activeElement;for(;(n=e==null?void 0:e.shadowRoot)!=null&&n.activeElement;)e=e.shadowRoot.activeElement;return e}function Sn(t,{scroll:e=!1}={}){const n=re(document);if(n&&n!==document.body&&n.isConnected)return null;for(const o of t){const r=typeof o=="function"?o():o;if(!r||!r.isConnected||typeof r.focus!="function"||r.disabled===!0)continue;const i=!r.hasAttribute("tabindex")&&!r.matches(Te);if(i&&r.setAttribute("tabindex","-1"),r.focus({preventScroll:!e}),re(r.ownerDocument)===r)return r;i&&r.removeAttribute("tabindex")}return null}function At(t,e){if(t.key!=="Tab")return!1;const n=re(),o=rt(e,n),r=o.filter(c=>c!==n||c.matches(Te));if(r.length===0)return t.preventDefault(),!0;const i=o.indexOf(n),a=i!==-1;return t.shiftKey?(!a||i===0)&&(t.preventDefault(),r[r.length-1].focus()):(!a||i===o.length-1)&&(t.preventDefault(),r[0].focus()),!0}function Tt(t){if(t.localName==="textarea"||t.isContentEditable)return!0;if(t.localName!=="input")return!1;const e=(t.getAttribute("type")||"text").toLowerCase();return!["button","checkbox","radio","submit","reset","file","range","color","image"].includes(e)}function Ct(t,{avoidTextEntry:e=!1}={}){const n=St(t),o=(e?n.find(r=>!Tt(r)):void 0)??n[0];return o?(o.focus({preventScroll:!0}),!0):!1}let q=0,k=null;const $e=()=>document.documentElement.getBoundingClientRect().width;function it(){if(q++,q>1)return;const t=document.body;k={overflow:t.style.overflow,paddingRight:t.style.paddingRight};const e=$e();t.style.overflow="hidden";const n=$e()-e;if(n>0){const o=parseFloat(getComputedStyle(t).paddingRight)||0;t.style.paddingRight=`${o+n}px`}t.setAttribute("data-hyperion-scroll-locked","")}function st(){if(q===0||(q--,q>0))return;const t=document.body;t.style.overflow=(k==null?void 0:k.overflow)??"",t.style.paddingRight=(k==null?void 0:k.paddingRight)??"",t.removeAttribute("data-hyperion-scroll-locked"),k=null}const Pe="hyperion-notification, #hyperion-notification, #hyperion-announce-polite, #hyperion-announce-assertive, hyperion-confirm, dialog[open]";let O=[],K=new Set,I=null;const Lt=t=>t.parentElement??(t.parentNode instanceof ShadowRoot?t.parentNode.host:null),Ot=t=>t.matches(Pe)||t.querySelector(Pe)!==null;function Mt(t){var r;const e=new Set,n=((r=t==null?void 0:t.ownerDocument)==null?void 0:r.body)??document.body;let o=t;for(;o&&o!==n&&o!==document.documentElement;){const i=Lt(o);if(!i)break;for(const a of i.children)a!==o&&!Ot(a)&&e.add(a);o=i}return e}function at(){const t=O[O.length-1],e=t?Mt(t):new Set;for(const o of K)e.has(o)||o.removeAttribute("inert");const n=new Set;for(const o of e)K.has(o)?n.add(o):o.hasAttribute("inert")||(o.setAttribute("inert",""),n.add(o));K=n}function lt(t){t&&!I&&typeof MutationObserver=="function"?(I=new MutationObserver(e=>{e.some(n=>n.target.localName==="dialog")&&at()}),I.observe(document.documentElement,{subtree:!0,attributes:!0,attributeFilter:["open"]})):!t&&I&&(I.disconnect(),I=null)}function fe(t,e){if(t)O.push(e);else{const n=O.lastIndexOf(e);if(n===-1)return;O.splice(n,1)}at(),lt(O.length>0)}function Rt(){q=0,k=null;for(const t of K)t.removeAttribute("inert");O=[],K=new Set,lt(!1)}function ct(t=document){for(const e of t.querySelectorAll("hyperion-notification:not([hidden])"))typeof e.dismiss=="function"?e.dismiss():e.setAttribute("hidden","")}const An=Object.freeze(Object.defineProperty({__proto__:null,dismissAllNotifications:ct,lockBodyScroll:it,resetScrollLock:Rt,setPageInert:fe,unlockBodyScroll:st},Symbol.toStringTag,{value:"Module"})),dt=Ae`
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
`,qe={sm:"(max-width: 639.98px)",md:"(max-width: 767.98px)",lg:"(max-width: 1023.98px)",xl:"(max-width: 1279.98px)"};class me extends se{constructor(){super(),this.label="",this.menuLabel="",this.closeLabel="Close",this.placement="inline",this.drawerBelow="",this._open=!1,this._below=!0,this._locked=!1,this._returnTo=null,this._media=null,this._watchedQuery=void 0,this._onOutsideClick=this._onOutsideClick.bind(this),this._onFocusOut=this._onFocusOut.bind(this),this._onMediaChange=this._onMediaChange.bind(this)}connectedCallback(){super.connectedCallback(),document.addEventListener("click",this._onOutsideClick),this.addEventListener("focusout",this._onFocusOut),this._watchBreakpoint()}disconnectedCallback(){super.disconnectedCallback(),document.removeEventListener("click",this._onOutsideClick),this.removeEventListener("focusout",this._onFocusOut),this._unwatchBreakpoint(),this._release(),this._open&&(this._open=!1,this.removeAttribute("open"))}willUpdate(e){e.has("drawerBelow")&&this.isConnected&&this._watchedQuery!==(qe[this.drawerBelow]??null)&&this._watchBreakpoint()}updated(e){var n;e.has("_open")&&((n=this.querySelector('[slot="trigger"]'))==null||n.setAttribute("aria-expanded",String(this._open)),this._open?(this.setAttribute("open",""),this._isDrawer()&&(this._hold(),ct(),requestAnimationFrame(()=>{var r,i,a;if(!this._open)return;const o=(r=this.shadowRoot)==null?void 0:r.querySelector('[part="body"]');o&&Ct(o,{avoidTextEntry:!0})||(a=(i=this.shadowRoot)==null?void 0:i.querySelector('[part="close"]'))==null||a.focus({preventScroll:!0})}))):(this.removeAttribute("open"),this._release()))}show(){if(this._open||this._isStatic())return;const e=re();this._returnTo=e&&e!==document.body&&!this.contains(e)?e:null,this._setOpen(!0)}close(){this._close()}_hold(){this._locked||(this._locked=!0,it(),fe(!0,this))}_release(){this._locked&&(this._locked=!1,st(),fe(!1,this))}_watchBreakpoint(){var n,o;this._unwatchBreakpoint();const e=qe[this.drawerBelow]??null;if(this._watchedQuery=e,!e||typeof window.matchMedia!="function"){this._below=!0;return}this._media=window.matchMedia(e),this._below=this._media.matches===!0,(o=(n=this._media).addEventListener)==null||o.call(n,"change",this._onMediaChange)}_unwatchBreakpoint(){var e,n;(n=(e=this._media)==null?void 0:e.removeEventListener)==null||n.call(e,"change",this._onMediaChange),this._media=null,this._watchedQuery=void 0}_onMediaChange(e){this._below=e.matches===!0,!this._below&&this._open&&this._setOpen(!1)}_opener(){var e;return this.querySelector('[slot="trigger"]')??((e=this.shadowRoot)==null?void 0:e.querySelector('[part="trigger"]'))}_hasTrigger(){return this.querySelector('[slot="trigger"]')!==null||!this.drawerBelow}_isDrawer(){return this.placement==="drawer"&&!this._isStatic()}_isStatic(){return!!this.drawerBelow&&!this._below}_setOpen(e){this._open!==e&&(this._open=e,e||this._release(),this._emitToggle())}_toggle(){this._isStatic()||(this._returnTo=null,this._setOpen(!this._open))}_close(){if(!this._open)return;const e=this._hasTrigger()?this._opener():this._returnTo;this._returnTo=null,this._setOpen(!1),e!=null&&e.isConnected&&e.focus({preventScroll:!0})}_emitToggle(){const e={open:this._open};this.dispatchEvent(new CustomEvent("hyperion-dropdown-toggle",{bubbles:!0,composed:!0,detail:e})),this.dispatchEvent(new CustomEvent(this._open?"hyperion-dropdown-open":"hyperion-dropdown-close",{bubbles:!0,composed:!0,detail:e}))}_onOutsideClick(e){!this._open||this._isDrawer()||e.composedPath().includes(this)||this._setOpen(!1)}_onFocusOut(e){var o;if(!this._open||this._isDrawer())return;const n=e.relatedTarget;n instanceof Node&&!this.contains(n)&&!((o=this.shadowRoot)!=null&&o.contains(n))&&this._setOpen(!1)}_onBackdropClick(){this._close()}_onTriggerKey(e){switch(e.key){case"Enter":case" ":e.preventDefault(),this._toggle(),this._open&&!this._isDrawer()&&this.updateComplete.then(()=>this._focusFirstItem());break;case"ArrowDown":e.preventDefault(),this._setOpen(!0),this.updateComplete.then(()=>this._focusFirstItem());break;case"Escape":this._close();break}}_onPanelKey(e){if(e.key==="Tab"&&this._isDrawer()&&this._open){At(e,e.currentTarget);return}switch(e.key){case"Escape":this._close();break;case"ArrowDown":e.preventDefault(),this._focusNextItem(1);break;case"ArrowUp":e.preventDefault(),this._focusNextItem(-1);break}}_getMenuItems(){const e=this.shadowRoot.querySelector("slot:not([name])");return e?e.assignedElements({flatten:!0}).flatMap(n=>n.matches('[role="menuitem"], a, button')?[n]:[...n.querySelectorAll('[role="menuitem"], a, button')]):[]}_focusFirstItem(){var n;(n=this._getMenuItems()[0])==null||n.focus({preventScroll:!0})}_focusNextItem(e){var a;const n=this._getMenuItems();if(!n.length)return;const o=document.activeElement,i=(n.indexOf(o)+e+n.length)%n.length;(a=n[i])==null||a.focus({preventScroll:!0})}_renderHeader(){return j`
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
                aria-haspopup="${e?"dialog":S}"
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
                role="${e?"dialog":S}"
                aria-modal="${e?"true":S}"
                aria-label="${e?this.menuLabel||S:S}"
                aria-hidden="${!this._open}"
                ?hidden=${!this._open}
                ?inert=${!this._open}
                @keydown=${this._onPanelKey}
            >
                ${e?this._renderHeader():S}
                <div part="body"><slot></slot></div>
            </div>
        `}}D(me,"properties",{label:{type:String,reflect:!0},menuLabel:{type:String,attribute:"menu-label",reflect:!0},closeLabel:{type:String,attribute:"close-label"},placement:{type:String,reflect:!0},drawerBelow:{type:String,attribute:"drawer-below",reflect:!0},_open:{state:!0},_below:{state:!0}}),D(me,"styles",[Ae`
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
    `,dt]);const Ne="hyperion-dropdown";var Je;const Dt=((Je=window.hyperion)==null?void 0:Je.define)??((t,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([t,e]));var te,Ze;(Ze=(te=window.hyperion)==null?void 0:te.isClaimed)!=null&&Ze.call(te,Ne)||Dt(Ne,me);const Tn=Object.freeze(Object.defineProperty({__proto__:null},Symbol.toStringTag,{value:"Module"})),be="hyperion-announce-polite",ge="hyperion-announce-assertive",It=" hyperion-announce ",$t="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0",ie=new WeakMap,z=new WeakMap,Fe=new WeakSet;function Ce(t){let e;try{e=[...t.querySelectorAll("dialog[open]")].filter(r=>r.matches(":modal"))}catch{return null}const n=e.filter(r=>!e.some(i=>i!==r&&r.contains(i))),o=t.activeElement;return n.find(r=>o&&r.contains(o))??n.at(-1)??null}function Be(t,e,n){const o=t.createElement("div");return o.id=e,o.setAttribute("role",n?"alert":"status"),o.setAttribute("aria-live",n?"assertive":"polite"),o.setAttribute("aria-atomic","true"),o.className="sr-only",o.style.cssText=$t,o}function Pt(t){let e=t.getElementById(be),n=t.getElementById(ge);return e&&n?{polite:e,assertive:n}:t.body?(e||(e=Be(t,be,!1),n?n.before(e):t.body.append(e)),n||(n=Be(t,ge,!0),e.after(n)),{polite:e,assertive:n}):null}function Q(t){const e=ie.get(t);e!==void 0&&(ie.delete(t),(t.ownerDocument.defaultView??window).cancelAnimationFrame(e))}function qt(t){ae(t.currentTarget.ownerDocument)}function He(t){const e=z.get(t);return e!=null&&e.isConnected?e:(z.delete(t),null)}function ae(t=document){const e=Pt(t);if(!e)return null;const{polite:n,assertive:o}=e,r=Ce(t);if(r){if(n.parentNode===r&&o.parentNode===r)return e;if(!He(t)){const a=t.createComment(It);n.closest("dialog")?t.body.append(a):n.before(a),z.set(t,a)}return Fe.has(r)||(Fe.add(r),r.addEventListener("close",qt)),n.textContent="",o.textContent="",r.append(n,o),e}if(!z.has(t))return e;const i=He(t);return z.delete(t),Q(n),Q(o),n.textContent="",o.textContent="",i?i.replaceWith(n,o):t.body.append(n,o),e}function ut(t,{assertive:e=!1}={}){const n=document,o=ae(n);if(!o)return;const r=e?o.assertive:o.polite,i=e?o.polite:o.assertive,a=String(t??"").replace(/\s+/g," ").trim();if(Q(i),i.textContent="",Q(r),r.textContent="",a==="")return;const c=n.defaultView??window;ie.set(r,c.requestAnimationFrame(()=>{ie.delete(r),r.textContent=a}))}function ce(t=document){for(const e of[be,ge]){const n=t.getElementById(e);n&&(Q(n),n.textContent="")}}const Nt=6e3,Ft=3500,Bt=8e3,Ht=1e3,Ut=1200,jt=["success","error","warning","info"],Ue=["data-error-generic","data-error-network","data-error-status","data-error-rate-limit"],Kt={success:J`<circle cx="12" cy="12" r="9"></circle><path d="M8 12.5l2.75 2.75L16 10"></path>`,error:J`<circle cx="12" cy="12" r="9"></circle><path d="M9 9l6 6M15 9l-6 6"></path>`,warning:J`<path d="M12 3.75 2.75 20h18.5L12 3.75z"></path><path d="M12 10v4.25M12 17.25h.01"></path>`,info:J`<circle cx="12" cy="12" r="9"></circle><path d="M12 11v5.25M12 7.75h.01"></path>`},zt=()=>typeof HTMLElement<"u"&&typeof HTMLElement.prototype.showPopover=="function",W=t=>t.getElementById("hyperion-notification")??t.querySelector("hyperion-notification[data-hyperion-notification]");let de=null;const je=new WeakSet,ue=new WeakMap,X=new WeakMap,Ke=new WeakSet;function ht(t){const e=X.get(t);return e!=null&&e.isConnected?e:(X.delete(t),null)}function pt(t){var o;const e=t.ownerDocument,n=ht(e);X.delete(e),n?n.replaceWith(t):(o=e.body)==null||o.append(t),ae(e)}function Wt(t){const e=t.currentTarget,n=W(e.ownerDocument);if(!n||!e.contains(n))return;const o=Ce(e.ownerDocument);o&&!n.hidden&&n.hasAttribute("popover")?ft(n,o):pt(n)}function ft(t,e){Ke.has(e)||(Ke.add(e),e.addEventListener("close",Wt)),e.append(t),ae(t.ownerDocument)}function Gt(t){const e=t.currentTarget,n=W(e);n&&typeof n.show=="function"&&n.show(t.detail??{})}function Qt(t){clearTimeout(ue.get(t)),t.setAttribute("data-hyperion-added",""),ue.set(t,setTimeout(()=>{ue.delete(t),t.removeAttribute("data-hyperion-added")},Ut))}function Xt(t){const e=t.target;if(!(e instanceof Element))return;const n=e.closest("form")??e.form??null;if(!n)return;const o=new Set(n.querySelectorAll('button[type="submit"], button[data-hyperion-atc]'));if(n.id)for(const r of n.ownerDocument.querySelectorAll("button[form]"))r.getAttribute("form")===n.id&&o.add(r);o.forEach(Qt)}const G=class G extends se{constructor(){super();D(this,"_dismiss",()=>{this._clearTimer(),this._hovered=!1,this._focused=!1,this.setAttribute("hidden",""),this._announced&&(this._announced=!1,ce(this.ownerDocument))});this.autoClose=Nt,this.closeLabel="Dismiss notification",this.tone="",this._timer=null,this._remaining=0,this._startedAt=0,this._hovered=!1,this._focused=!1,this._popover=!1,this._announced=!1,this._onPointerEnter=()=>{this._hovered=!0,this._pauseTimer()},this._onPointerLeave=()=>{this._hovered=!1,this._resumeTimer()},this._onFocusIn=()=>{this._focused=!0,this._pauseTimer()},this._onFocusOut=n=>{const o=n.relatedTarget;o&&typeof this.contains=="function"&&this.contains(o)||(this._focused=!1,this._resumeTimer())},this._onKeyDown=n=>{n.key==="Escape"&&this._dismiss()}}static install(n){!n||je.has(n)||(je.add(n),n.addEventListener("hyperion:notify",Gt),n.addEventListener("hyperion:cart-added",Xt))}connectedCallback(){super.connectedCallback(),G.install(this.ownerDocument),this._dropLiveRegion(),this._carryErrorStrings(),this.addEventListener("pointerenter",this._onPointerEnter),this.addEventListener("pointerleave",this._onPointerLeave),this.addEventListener("focusin",this._onFocusIn),this.addEventListener("focusout",this._onFocusOut),this.addEventListener("keydown",this._onKeyDown),zt()&&(this.hasAttribute("popover")||this.setAttribute("popover","manual"),this._popover=!0),this._syncPopover(!1),this._startTimer(),this._announceIfShown(),queueMicrotask(()=>this._followModal()),this._hiddenObserver=new MutationObserver(()=>{this._followModal()||(this._clearTimer(),this._syncPopover(!0),this._startTimer(),this.hasAttribute("hidden")?this._announced&&(this._announced=!1,ce(this.ownerDocument)):this._announceIfShown())}),this._hiddenObserver.observe(this,{attributes:!0,attributeFilter:["hidden"]})}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener("pointerenter",this._onPointerEnter),this.removeEventListener("pointerleave",this._onPointerLeave),this.removeEventListener("focusin",this._onFocusIn),this.removeEventListener("focusout",this._onFocusOut),this.removeEventListener("keydown",this._onKeyDown),this._clearTimer(),this._hiddenObserver&&(this._hiddenObserver.disconnect(),this._hiddenObserver=null),queueMicrotask(()=>{this._returnIfLost(),this._clearIfReplaced()})}updated(n){n.has("autoClose")&&(this._clearTimer(),this._startTimer())}_carryErrorStrings(){de===null&&Ue.some(n=>this.hasAttribute(n))&&(de=Ue.map(n=>[n,this.getAttribute(n)]));for(const[n,o]of de??[])o!==null&&!this.hasAttribute(n)&&this.setAttribute(n,o)}_syncPopover(n){if(!(!this._popover||!this.isConnected))try{const o=this.matches(":popover-open");if(this.hasAttribute("hidden")){o&&this.hidePopover();return}o&&n&&this.hidePopover(),(!o||n)&&this.showPopover()}catch{this._popover=!1,this.removeAttribute("popover")}}_followModal(){if(!this._popover||!this.isConnected||this.hasAttribute("hidden"))return!1;const n=this.ownerDocument;if(W(n)!==this)return!1;const o=Ce(n);if(!o||o.contains(this))return!1;if(!ht(n)){const r=n.createComment(" hyperion-notification ");this.closest("dialog")?n.body.append(r):this.before(r),X.set(n,r)}return ft(this,o),!0}_returnIfLost(){if(this.isConnected)return;const n=this.ownerDocument;!X.has(n)||W(n)||pt(this)}_clearIfReplaced(){if(this.isConnected||!this._announced)return;this._announced=!1;const n=this.ownerDocument,o=W(n);(!o||o.hasAttribute("hidden"))&&ce(n)}_dropLiveRegion(){this.removeAttribute("role"),this.removeAttribute("aria-live")}_announcementText(){const n=this.querySelector("a[data-hyperion-notification-action]"),o=[];for(const r of this.childNodes)r!==n&&o.push(r.textContent??"");return n&&n.parentNode===this&&o.push(n.textContent??""),o.join(" ").replace(/\s+/g," ").trim()}_announceIfShown(){if(this._announced||!this.isConnected||this.hasAttribute("hidden"))return;const n=this._announcementText();n!==""&&(this._announced=!0,ut(n,{assertive:this.getAttribute("data-tone")==="error"}))}_startTimer(){this.hasAttribute("hidden")||!this.autoClose||this.autoClose<=0||(this._remaining=this.autoClose,!(this._hovered||this._focused)&&this._schedule(this._remaining))}_schedule(n){this._startedAt=Date.now(),this._timer=setTimeout(()=>this._dismiss(),n)}_pauseTimer(){if(!this._timer)return;const n=Date.now()-this._startedAt;this._remaining=Math.max(this._remaining-n,Ht),clearTimeout(this._timer),this._timer=null}_resumeTimer(){this._timer||this._hovered||this._focused||this.hasAttribute("hidden")||!this.autoClose||this.autoClose<=0||this._schedule(this._remaining||this.autoClose)}_clearTimer(){this._timer&&(clearTimeout(this._timer),this._timer=null),this._remaining=0}dismiss(){this._dismiss()}show({tone:n,text:o,autoClose:r}={}){const i=String(o??"").trim();if(i==="")return;const a=jt.includes(n)?n:"error";let c;r===!1?c=0:typeof r=="number"&&r>=0?c=r:c=a==="success"?Ft:Bt;const u=this.ownerDocument.createElement("p");u.className="font-medium",u.textContent=i,this.replaceChildren(u),this._dropLiveRegion(),this.setAttribute("data-tone",a),this.setAttribute("auto-close",String(c)),this.hidden=!0,this.hidden=!1,this._announced=!1,this._announceIfShown()}render(){const n=Kt[this.tone];return j`
            <div class="row">
                ${n?j`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${n}</svg>`:S}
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
        `}};D(G,"properties",{autoClose:{type:Number,attribute:"auto-close"},closeLabel:{type:String,attribute:"close-label"},tone:{type:String,attribute:"data-tone"}}),D(G,"styles",[Ae`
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
    `,dt]);let we=G;const ze="hyperion-notification";var et;const Yt=((et=window.hyperion)==null?void 0:et.define)??((t,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([t,e]));var ne,tt;(tt=(ne=window.hyperion)==null?void 0:ne.isClaimed)!=null&&tt.call(ne,ze)||Yt(ze,we);const Cn=Object.freeze(Object.defineProperty({__proto__:null},Symbol.toStringTag,{value:"Module"})),Vt="(prefers-reduced-motion: reduce)";function Jt(){return typeof matchMedia=="function"&&matchMedia(Vt).matches===!0}function Ln(){return Jt()?"auto":"smooth"}const Zt=["p","br","strong","em","b","i","u","ul","ol","li","a","span","div","h1","h2","h3","h4","h5","h6"],en=["div","span","b","strong","i","em","u","a"],tn={tags:en,linkAttributes:["href"],linkProtocols:["http:","https:"]},nn=["href","title","rel","target"],on=["http:","https:","mailto:","tel:"],mt=new Set(["script","style","template","noscript","iframe","object","embed","svg","math","textarea","title","head"]);function bt(t){const e=new DOMParser().parseFromString(`<div>${t}</div>`,"text/html");return{doc:e,root:e.body.firstElementChild}}function rn(t,e){try{return e.has(new URL(t,window.location.origin).protocol)}catch{return!1}}function sn(t,e,n){for(const a of Array.from(t.attributes)){const c=a.name.toLowerCase();n.linkAttributes.has(c)&&e.setAttribute(c,a.value)}const o=e.getAttribute("href")??"";o&&!rn(o.trim(),n.linkProtocols)&&e.removeAttribute("href");const r=e.getAttribute("target");r!==null&&r!=="_blank"&&e.removeAttribute("target");const i=e.getAttribute("href")??"";(/^https?:/i.test(i)||e.getAttribute("target")==="_blank")&&e.setAttribute("rel","noopener noreferrer")}function ye(t,e,n,o){e.childNodes.forEach(r=>{if(r.nodeType===3){n.appendChild(t.createTextNode(r.textContent??""));return}if(r.nodeType!==1)return;const i=r,a=i.tagName.toLowerCase();if(mt.has(a))return;if(!o.tags.has(a)){ye(t,i,n,o);return}const c=t.createElement(a);a==="a"&&sn(i,c,o),ye(t,i,c,o),n.appendChild(c)})}function an(t,e={}){const{doc:n,root:o}=bt(String(t??""));if(!o)return"";const r=n.createElement("div");return ye(n,o,r,{tags:new Set(e.tags??Zt),linkAttributes:new Set(e.linkAttributes??nn),linkProtocols:new Set(e.linkProtocols??on)}),r.innerHTML}function ln(t){return an(t,tn)}function On(t){const{doc:e,root:n}=bt(String(t??""));return n?(n.querySelectorAll(Array.from(mt).join(",")).forEach(o=>o.remove()),n.querySelectorAll("br").forEach(o=>o.replaceWith(e.createTextNode(", "))),(n.textContent??"").replace(/\s+/g," ").replace(/ ,/g,",").trim()):""}const _e="mage-messages",We={success:"border-success/40 bg-success/10 text-success-strong",error:"border-error/40 bg-error/10 text-error-strong",warning:"border-warning/40 bg-warning/10 text-warning-strong",notice:"border-info/40 bg-info/10 text-info-strong"};function cn(){for(const t of document.cookie.split(";")){const e=t.trim();if(e.indexOf(_e+"=")===0)try{const n=JSON.parse(decodeURIComponent(e.substring(_e.length+1)));return Array.isArray(n)?n:[]}catch{return[]}}return[]}function dn(){document.cookie=`${_e}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`}function un(t){var n;const e=(n=t==null?void 0:t.detail)==null?void 0:n.xhr;return!e||typeof e.getResponseHeader!="function"?!1:["HX-Redirect","HX-Location","HX-Refresh"].some(o=>!!e.getResponseHeader(o))}class hn extends se{createRenderRoot(){return this}render(){return S}connectedCallback(){super.connectedCallback(),this._onRequestFinished=n=>{un(n)||this._renderCookieMessages()},document.addEventListener("htmx:afterRequest",this._onRequestFinished);const e=this._announcedPrinted?[]:[...this.querySelectorAll(":scope > [data-tone]:not([role], [aria-live])")];this._announcedPrinted=!0,this._renderCookieMessages(e)}disconnectedCallback(){super.disconnectedCallback(),document.removeEventListener("htmx:afterRequest",this._onRequestFinished)}_renderCookieMessages(e=[]){const n=cn();n.length>0&&dn();const o=[];for(const i of n){if(!i||typeof i.text!="string")continue;const a=ln(i.text);if(a.trim()==="")continue;const c=typeof i.type=="string"&&We[i.type]?i.type:"notice",u=document.createElement("div");u.setAttribute("data-tone",c),u.className=`my-3 rounded-lg border px-4 py-3 text-sm ${We[c]}`,u.innerHTML=a,this.appendChild(u),o.push(u)}o.length>0&&this.scrollIntoView({block:"nearest"});const r=[...e,...o];r.length!==0&&ut(r.map(i=>i.textContent).join(" "),{assertive:r.some(i=>i.getAttribute("data-tone")==="error")})}}const Ge="hyperion-messages";var nt;const pn=((nt=window.hyperion)==null?void 0:nt.define)??((t,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([t,e]));var oe,ot;(ot=(oe=window.hyperion)==null?void 0:oe.isClaimed)!=null&&ot.call(oe,Ge)||pn(Ge,hn);const Mn=Object.freeze(Object.defineProperty({__proto__:null},Symbol.toStringTag,{value:"Module"}));class Rn extends se{createRenderRoot(){return this}}const $="is-open",H="is-closed",P="[data-hyperion-topmenu]",ve=`${P} > li`,ke="[data-hyperion-submenu]",gt="[data-hyperion-root-toggle]",he="data-hyperion-hover-intent",Qe="data-hyperion-current-branch",fn=":scope > a[href], :scope > div:not([data-hyperion-mega-panel]) > a[href]",mn=":scope > [data-hyperion-submenu] > li > a[href][data-hyperion-shop-all]",Ee=t=>t.querySelector(fn)??t.querySelector(mn),Z=t=>t.querySelector(`:scope > div > ${gt}`),ee=new WeakMap,xe=t=>t.closest("hyperion-dropdown")!==null;function L(t){var n;const e=(n=t==null?void 0:t.closest)==null?void 0:n.call(t,ve);return!e||xe(e)||!e.querySelector(`:scope > ${ke}`)?null:e}function Xe(t){const e=t.split("/").filter(Boolean);return e.length&&(e[e.length-1]=e[e.length-1].replace(/\.[a-z0-9]+$/i,"")),e}const Ye=t=>t.replace(/\/+$/,"")||"/";function wt(t=document,e=window.location){const n=Ye(e.pathname),o=Xe(e.pathname);for(const r of t.querySelectorAll(P)){const i=[...r.children].map(p=>p.localName==="li"?Ee(p):null).filter(Boolean);let a=null,c=null,u=0;for(const p of i){p.getAttribute("aria-current")==="page"&&p.removeAttribute("aria-current"),p.removeAttribute(Qe);let b;try{b=new URL(p.getAttribute("href"),e.href)}catch{continue}if(b.origin!==e.origin)continue;if(Ye(b.pathname)===n){a??(a=p);continue}const w=Xe(b.pathname);w.length===0||w.length>=o.length||w.every((y,f)=>y===o[f])&&w.length>u&&(c=p,u=w.length)}a?a.setAttribute("aria-current","page"):c==null||c.setAttribute(Qe,"")}}function bn(t=document,{delay:e=250,switchDelay:n=100}={}){if(ee.has(t))return ee.get(t);const o=new Map;let r=null,i=null,a=null,c=null;const u=new Set;let p=!1,b=null,w=null;const y=s=>{clearTimeout(o.get(s)),o.delete(s)},f=()=>{clearTimeout(r),r=null,i=null},M=(s,l)=>{var d;s.classList.toggle($,l),l||u.delete(s),(d=Z(s))==null||d.setAttribute("aria-expanded",l?"true":"false")},A=s=>{y(s),M(s,!1)},N=s=>{c===s&&(a=s),A(s)},T=()=>[...t.querySelectorAll(`${ve}.${$}`)].filter(s=>!xe(s)),C=(s,l=!1)=>{f(),y(s);for(const d of T())d!==s&&A(d);M(s,!0),l&&u.add(s)},R=s=>{y(s),o.set(s,setTimeout(()=>{o.delete(s),M(s,!1)},e))},E=()=>{for(const s of t.querySelectorAll(P))xe(s)||s.setAttribute(he,"")},_=s=>{p=s.pointerType==="touch"},F=s=>{var h,m,x;if(p)return;const l=L(s.target);if(c=l,l&&l===a||((x=(m=(h=s.target).closest)==null?void 0:m.call(h,`${P} li.${H}`))==null||x.classList.remove(H),!l))return;y(l),T().filter(Y=>Y!==l).length===0?C(l):i!==l&&(f(),i=l,r=setTimeout(()=>C(l),n))},B=s=>{if(p)return;const l=L(s.target);if(!l)return;const d=s.relatedTarget;d&&l.contains(d)||(c===l&&(c=null),a===l&&(a=null),i===l&&f(),l.classList.contains($)&&!u.has(l)&&R(l))},g=s=>{var h,m;const l=(m=(h=s.target).closest)==null?void 0:m.call(h,gt),d=l?L(l):null;!d||Z(d)!==l||(s.preventDefault(),d.classList.contains($)?N(d):C(d,!0))},v=s=>{_(s);const l=L(s.target);b=l,clearTimeout(w),w=setTimeout(()=>{b=null},0);for(const d of T())d!==l&&A(d)},vt=s=>s.querySelector(":scope > a, :scope > div:not([data-hyperion-mega-panel]) a"),kt=s=>{var h;if(s.altKey||s.ctrlKey||s.metaKey||s.shiftKey)return;const l=s.target,d=l instanceof Element?L(l):null;!d||l!==Ee(d)&&l!==Z(d)||(s.preventDefault(),C(d,!0),(h=d.querySelector(`:scope > ${ke} a[href]`))==null||h.focus({preventScroll:!0}))},Le=s=>{var Y,Re,De;if(s.defaultPrevented)return;if(s.key==="ArrowDown"){kt(s);return}if(s.key!=="Escape")return;const l=s.target;if(!(l instanceof Element)||l.closest("hyperion-dropdown"))return;const d=l.closest(P)?l.closest(ke):null,h=(Y=d==null?void 0:d.parentElement)==null?void 0:Y.closest("li");if(d&&h&&!h.matches(ve)){s.preventDefault(),h.classList.add(H),(Re=vt(h))==null||Re.focus();return}const m=L(l);if(m!=null&&m.classList.contains($)){s.preventDefault(),f();const V=Ee(m);l!==V&&((De=Z(m)??V)==null||De.focus({preventScroll:!0})),N(m);return}const x=T();if(x.length!==0){s.preventDefault(),f();for(const V of x)N(V)}},Oe=s=>{var m,x;const l=s.relatedTarget,d=(x=(m=s.target).closest)==null?void 0:x.call(m,`${P} li.${H}`);d&&!(l&&d.contains(l))&&d.classList.remove(H);const h=L(s.target);if(h!=null&&h.classList.contains($)&&!(l&&h.contains(l))&&!(!l&&b===h)){if(c===h){u.delete(h);return}A(h)}},le=()=>{E(),wt(t)};t.addEventListener("pointerover",_),t.addEventListener("pointerdown",v),t.addEventListener("mouseover",F),t.addEventListener("mouseout",B),t.addEventListener("click",g),t.addEventListener("keydown",Le),t.addEventListener("focusout",Oe),t.addEventListener("htmx:afterSwap",le),le();const Me=()=>{t.removeEventListener("pointerover",_),t.removeEventListener("pointerdown",v),t.removeEventListener("mouseover",F),t.removeEventListener("mouseout",B),t.removeEventListener("click",g),t.removeEventListener("keydown",Le),t.removeEventListener("focusout",Oe),t.removeEventListener("htmx:afterSwap",le);for(const s of o.values())clearTimeout(s);o.clear(),clearTimeout(w),f();for(const s of t.querySelectorAll(`[${he}]`))s.removeAttribute(he);ee.delete(t)};return ee.set(t,Me),Me}const Dn=Object.freeze(Object.defineProperty({__proto__:null,installMegaHover:bn,markCurrentItem:wt},Symbol.toStringTag,{value:"Module"})),pe="data-hyperion-header-hidden",yt="data-hyperion-header-autohide",gn=`[${yt}]`,wn=".page-header",yn="(max-width: 1023.98px)",_n="(prefers-reduced-motion: reduce)",vn=64,Se='hyperion-dropdown[placement="drawer"][open], hyperion-mini-cart[open], [data-hyperion-search-panel]:not([hidden])',_t="hyperion-dropdown[open], [data-hyperion-topmenu] > li.is-open";let U=null;const Ve=t=>typeof window.matchMedia=="function"?window.matchMedia(t):null;function kn(t=document){var F,B;if(U)return U;const e=t.querySelector(gn);if(!e)return()=>{};const n=e.closest(wn)??e,o=t.documentElement,r=Ve(yn),i=Ve(_n),a=(e.getAttribute(yt)||"mobile").split(/\s+/),c=()=>a.includes(r&&!r.matches?"desktop":"mobile");let u=window.scrollY,p=0,b=!1,w=0;const y=()=>o.hasAttribute(pe),f=()=>o.removeAttribute(pe),M=()=>{const g=t.activeElement;if(!g||!n.contains(g))return!1;try{return g.matches(":focus-visible")}catch{return!0}},A=()=>!c()||(i==null?void 0:i.matches)===!0||t.body.hasAttribute("data-hyperion-scroll-locked")||n.querySelector(Se)!==null||n.querySelector(_t)!==null||t.querySelector("dialog[open]")!==null||M(),N=()=>{b=!1;const g=Math.max(0,window.scrollY),v=g-u;if(u=g,v!==0){if(A()){p=0,f();return}p=p>0==v>0?p+v:v,g<=n.offsetHeight?f():p>vn&&!y()?o.setAttribute(pe,""):p<=-8&&y()&&f()}},T=()=>{b||(b=!0,w=requestAnimationFrame(N))},C=()=>{M()&&f()},R=()=>{A()&&f()},E=typeof MutationObserver=="function"?new MutationObserver(()=>{t.body.hasAttribute("data-hyperion-scroll-locked")&&f()}):null,_=typeof MutationObserver=="function"?new MutationObserver(()=>{y()&&n.querySelector(Se)!==null&&f()}):null;return window.addEventListener("scroll",T,{passive:!0}),n.addEventListener("focusin",C),(F=r==null?void 0:r.addEventListener)==null||F.call(r,"change",R),(B=i==null?void 0:i.addEventListener)==null||B.call(i,"change",R),E==null||E.observe(t.body,{attributes:!0,attributeFilter:["data-hyperion-scroll-locked"]}),_==null||_.observe(n,{attributes:!0,subtree:!0,attributeFilter:["open","hidden"]}),U=()=>{var g,v;window.removeEventListener("scroll",T),n.removeEventListener("focusin",C),(g=r==null?void 0:r.removeEventListener)==null||g.call(r,"change",R),(v=i==null?void 0:i.removeEventListener)==null||v.call(i,"change",R),E==null||E.disconnect(),_==null||_.disconnect(),b&&cancelAnimationFrame(w),f(),U=null},U}const In=Object.freeze(Object.defineProperty({__proto__:null,OPEN_MENUS:_t,OPEN_PANELS:Se,installHeaderScroll:kn},Symbol.toStringTag,{value:"Module"}));export{Te as F,Rn as H,Ln as a,ut as b,St as c,ct as d,re as e,Sn as f,Ct as g,On as h,An as i,Tn as j,Cn as k,it as l,Mn as m,Dn as n,In as o,Jt as p,dt as r,fe as s,At as t,st as u};
//# sourceMappingURL=header.0Ggy7ZG8.js.map
