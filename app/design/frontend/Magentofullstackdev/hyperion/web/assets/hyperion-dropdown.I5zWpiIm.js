var w=Object.defineProperty;var m=(o,e,t)=>e in o?w(o,e,{enumerable:!0,configurable:!0,writable:!0,value:t}):o[e]=t;var l=(o,e,t)=>m(o,typeof e!="symbol"?e+"":e,t);import{i as b,a as g,b as d,A as i}from"./lit-element.CJ7RUaGP.js";import{f,d as _,t as v}from"./focus-trap.0DL_v2Qj.js";import{dismissAllNotifications as y,lockBodyScroll as k,setPageInert as p,unlockBodyScroll as x}from"./scroll-lock.0zPi0x8M.js";import{r as C}from"./motion-styles.6ET9iPU_.js";const c={sm:"(max-width: 639.98px)",md:"(max-width: 767.98px)",lg:"(max-width: 1023.98px)",xl:"(max-width: 1279.98px)"};class h extends b{constructor(){super(),this.label="",this.menuLabel="",this.closeLabel="Close",this.placement="inline",this.drawerBelow="",this._open=!1,this._below=!0,this._locked=!1,this._returnTo=null,this._media=null,this._watchedQuery=void 0,this._onOutsideClick=this._onOutsideClick.bind(this),this._onFocusOut=this._onFocusOut.bind(this),this._onMediaChange=this._onMediaChange.bind(this)}connectedCallback(){super.connectedCallback(),document.addEventListener("click",this._onOutsideClick),this.addEventListener("focusout",this._onFocusOut),this._watchBreakpoint()}disconnectedCallback(){super.disconnectedCallback(),document.removeEventListener("click",this._onOutsideClick),this.removeEventListener("focusout",this._onFocusOut),this._unwatchBreakpoint(),this._release(),this._open&&(this._open=!1,this.removeAttribute("open"))}willUpdate(e){e.has("drawerBelow")&&this.isConnected&&this._watchedQuery!==(c[this.drawerBelow]??null)&&this._watchBreakpoint()}updated(e){var t;e.has("_open")&&((t=this.querySelector('[slot="trigger"]'))==null||t.setAttribute("aria-expanded",String(this._open)),this._open?(this.setAttribute("open",""),this._isDrawer()&&(this._hold(),y(),requestAnimationFrame(()=>{var s,a,n;if(!this._open)return;const r=(s=this.shadowRoot)==null?void 0:s.querySelector('[part="body"]');r&&f(r,{avoidTextEntry:!0})||(n=(a=this.shadowRoot)==null?void 0:a.querySelector('[part="close"]'))==null||n.focus({preventScroll:!0})}))):(this.removeAttribute("open"),this._release()))}show(){if(this._open||this._isStatic())return;const e=_();this._returnTo=e&&e!==document.body&&!this.contains(e)?e:null,this._setOpen(!0)}close(){this._close()}_hold(){this._locked||(this._locked=!0,k(),p(!0,this))}_release(){this._locked&&(this._locked=!1,x(),p(!1,this))}_watchBreakpoint(){var t,r;this._unwatchBreakpoint();const e=c[this.drawerBelow]??null;if(this._watchedQuery=e,!e||typeof window.matchMedia!="function"){this._below=!0;return}this._media=window.matchMedia(e),this._below=this._media.matches===!0,(r=(t=this._media).addEventListener)==null||r.call(t,"change",this._onMediaChange)}_unwatchBreakpoint(){var e,t;(t=(e=this._media)==null?void 0:e.removeEventListener)==null||t.call(e,"change",this._onMediaChange),this._media=null,this._watchedQuery=void 0}_onMediaChange(e){this._below=e.matches===!0,!this._below&&this._open&&this._setOpen(!1)}_opener(){var e;return this.querySelector('[slot="trigger"]')??((e=this.shadowRoot)==null?void 0:e.querySelector('[part="trigger"]'))}_hasTrigger(){return this.querySelector('[slot="trigger"]')!==null||!this.drawerBelow}_isDrawer(){return this.placement==="drawer"&&!this._isStatic()}_isStatic(){return!!this.drawerBelow&&!this._below}_setOpen(e){this._open!==e&&(this._open=e,e||this._release(),this._emitToggle())}_toggle(){this._isStatic()||(this._returnTo=null,this._setOpen(!this._open))}_close(){if(!this._open)return;const e=this._hasTrigger()?this._opener():this._returnTo;this._returnTo=null,this._setOpen(!1),e!=null&&e.isConnected&&e.focus({preventScroll:!0})}_emitToggle(){const e={open:this._open};this.dispatchEvent(new CustomEvent("hyperion-dropdown-toggle",{bubbles:!0,composed:!0,detail:e})),this.dispatchEvent(new CustomEvent(this._open?"hyperion-dropdown-open":"hyperion-dropdown-close",{bubbles:!0,composed:!0,detail:e}))}_onOutsideClick(e){!this._open||this._isDrawer()||e.composedPath().includes(this)||this._setOpen(!1)}_onFocusOut(e){var r;if(!this._open||this._isDrawer())return;const t=e.relatedTarget;t instanceof Node&&!this.contains(t)&&!((r=this.shadowRoot)!=null&&r.contains(t))&&this._setOpen(!1)}_onBackdropClick(){this._close()}_onTriggerKey(e){switch(e.key){case"Enter":case" ":e.preventDefault(),this._toggle(),this._open&&!this._isDrawer()&&this.updateComplete.then(()=>this._focusFirstItem());break;case"ArrowDown":e.preventDefault(),this._setOpen(!0),this.updateComplete.then(()=>this._focusFirstItem());break;case"Escape":this._close();break}}_onPanelKey(e){if(e.key==="Tab"&&this._isDrawer()&&this._open){v(e,e.currentTarget);return}switch(e.key){case"Escape":this._close();break;case"ArrowDown":e.preventDefault(),this._focusNextItem(1);break;case"ArrowUp":e.preventDefault(),this._focusNextItem(-1);break}}_getMenuItems(){const e=this.shadowRoot.querySelector("slot:not([name])");return e?e.assignedElements({flatten:!0}).flatMap(t=>t.matches('[role="menuitem"], a, button')?[t]:[...t.querySelectorAll('[role="menuitem"], a, button')]):[]}_focusFirstItem(){var t;(t=this._getMenuItems()[0])==null||t.focus({preventScroll:!0})}_focusNextItem(e){var n;const t=this._getMenuItems();if(!t.length)return;const r=document.activeElement,a=(t.indexOf(r)+e+t.length)%t.length;(n=t[a])==null||n.focus({preventScroll:!0})}_renderHeader(){return d`
            <div part="header">
                <h2 part="title">${this.menuLabel}</h2>
                <button part="close" type="button" aria-label="${this.closeLabel||"Close"}" @click=${this._close}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M6 18L18 6M6 6l12 12"></path>
                    </svg>
                </button>
            </div>
        `}render(){if(this._isStatic())return d`<slot></slot>`;const e=this._isDrawer();return d`
            <slot name="trigger" @click=${this._toggle} @keydown=${this._onTriggerKey}></slot>
            <button
                part="trigger"
                aria-haspopup="${e?"dialog":i}"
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
                role="${e?"dialog":i}"
                aria-modal="${e?"true":i}"
                aria-label="${e?this.menuLabel||i:i}"
                aria-hidden="${!this._open}"
                ?hidden=${!this._open}
                ?inert=${!this._open}
                @keydown=${this._onPanelKey}
            >
                ${e?this._renderHeader():i}
                <div part="body"><slot></slot></div>
            </div>
        `}}l(h,"properties",{label:{type:String,reflect:!0},menuLabel:{type:String,attribute:"menu-label",reflect:!0},closeLabel:{type:String,attribute:"close-label"},placement:{type:String,reflect:!0},drawerBelow:{type:String,attribute:"drawer-below",reflect:!0},_open:{state:!0},_below:{state:!0}}),l(h,"styles",[g`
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
    `,C]);var u;const S=((u=window.hyperion)==null?void 0:u.define)??((o,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([o,e]));S("hyperion-dropdown",h);
//# sourceMappingURL=hyperion-dropdown.I5zWpiIm.js.map
