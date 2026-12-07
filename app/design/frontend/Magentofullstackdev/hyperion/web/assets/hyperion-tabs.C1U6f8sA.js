var k=Object.defineProperty;var $=(o,e,a)=>e in o?k(o,e,{enumerable:!0,configurable:!0,writable:!0,value:a}):o[e]=a;var s=(o,e,a)=>$(o,typeof e!="symbol"?e+"":e,a);import{a as w,i as y,b as r,A}from"./entry.DqyW4esB.js";import{r as x}from"./header.B1DnCpQA.js";const C={sm:640,md:768,lg:1024,xl:1280},I=typeof HTMLElement<"u"&&"onbeforematch"in HTMLElement.prototype;function S(o){try{return decodeURIComponent(o)}catch{return o}}const g=o=>o.label||o.getAttribute("label")||"";class p extends w{constructor(){super(),this.label="",this.active=!1}render(){return r`<slot></slot>`}}s(p,"properties",{label:{type:String},active:{type:Boolean,reflect:!0}}),s(p,"styles",[y`
        :host {
            display: block;
        }
        :host([hidden]:not([hidden="until-found"])) {
            display: none;
        }
    `,x]);let E=0;class b extends w{constructor(){super(),this.tablistLabel="",this.accordionBelow="",this._activeIndex=0,this._tabs=[],this._accordion=!1,this._open=new Set([0]),this._uid=`htabs-${++E}`,this._media=null,this._onMediaChange=()=>{var e;return this._setAccordion(!!((e=this._media)!=null&&e.matches))},this._onHashChange=()=>this._revealHashTarget(),this._onBeforeMatch=e=>this._reveal(this._tabs.indexOf(e.target))}connectedCallback(){super.connectedCallback(),window.addEventListener("hashchange",this._onHashChange),this.addEventListener("beforematch",this._onBeforeMatch),this._watchMedia(),this.onSlotChange()}disconnectedCallback(){var e,a;super.disconnectedCallback(),window.removeEventListener("hashchange",this._onHashChange),this.removeEventListener("beforematch",this._onBeforeMatch),(a=(e=this._media)==null?void 0:e.removeEventListener)==null||a.call(e,"change",this._onMediaChange),this._media=null}willUpdate(e){e.has("accordionBelow")&&this.isConnected&&this._watchMedia()}_watchMedia(){var a,t,i,n,c;(t=(a=this._media)==null?void 0:a.removeEventListener)==null||t.call(a,"change",this._onMediaChange),this._media=null;const e=C[String(this.accordionBelow||"").trim()];e&&typeof window.matchMedia=="function"&&(this._media=window.matchMedia(`(max-width: ${e-.02}px)`),(n=(i=this._media).addEventListener)==null||n.call(i,"change",this._onMediaChange)),this._setAccordion(!!((c=this._media)!=null&&c.matches))}_setAccordion(e){e!==this._accordion&&(e?this._open=new Set([this._activeIndex]):!this._open.has(this._activeIndex)&&this._open.size&&(this._activeIndex=Math.min(...this._open)),this._accordion=e,this._applyActiveState())}onSlotChange(){const e=[...this.children].filter(t=>{var i;return((i=t.tagName)==null?void 0:i.toLowerCase())==="hyperion-tab"});e.forEach((t,i)=>{const n=`tab-${i}`;t.getAttribute("slot")!==n&&t.setAttribute("slot",n)});const a=e.length===this._tabs.length&&e.every((t,i)=>t===this._tabs[i]);a||(this._tabs=e),this._activeIndex>=e.length&&(this._activeIndex=0),this._applyActiveState(),a||this._revealHashTarget()}_revealHashTarget(){const e=S(window.location.hash.slice(1));if(!e)return;const a=document.getElementById(e),t=a?this._tabs.findIndex(i=>i.contains(a)):-1;t!==-1&&(this._isOpen(t)||this._reveal(t),this.updateComplete.then(()=>a.scrollIntoView({block:"start"})))}_isOpen(e){return this._accordion?this._open.has(e):e===this._activeIndex}_reveal(e){e<0||(this._accordion?this._toggle(e,!0):this.activate(e))}activate(e){this._activeIndex=e,this._accordion&&(this._open=new Set([...this._open,e])),this._applyActiveState(),this._dispatchChange(e)}_toggle(e,a){const t=a??!this._open.has(e),i=new Set(this._open);t?(i.add(e),this._activeIndex=e):i.delete(e),this._open=i,this._applyActiveState(),t&&this._dispatchChange(e)}_dispatchChange(e){this.dispatchEvent(new CustomEvent("hyperion-tabs-change",{bubbles:!0,composed:!0,detail:{index:e}}))}_applyActiveState(){this._tabs.forEach((e,a)=>{const t=this._isOpen(a);e.toggleAttribute("active",t),t?e.removeAttribute("hidden"):e.setAttribute("hidden",I?"until-found":"")}),!this._accordion&&this.updateComplete.then(()=>{var a;(((a=this.shadowRoot)==null?void 0:a.querySelectorAll('[part="tab"]'))??[]).forEach((t,i)=>{t.setAttribute("tabindex",i===this._activeIndex?"0":"-1"),t.setAttribute("aria-selected",String(i===this._activeIndex))})})}onKeyDown(e){var u,v;const a=this._tabs.length;if(!a||e.altKey||e.ctrlKey||e.metaKey)return;let t=this._activeIndex;const i=getComputedStyle(this).direction==="rtl",n=i?"ArrowLeft":"ArrowRight",c=i?"ArrowRight":"ArrowLeft";switch(e.key){case n:e.preventDefault(),t=(this._activeIndex+1)%a;break;case c:e.preventDefault(),t=(this._activeIndex-1+a)%a;break;case"Home":e.preventDefault(),t=0;break;case"End":e.preventDefault(),t=a-1;break;case"Enter":case" ":{e.preventDefault();const d=(u=this.shadowRoot)==null?void 0:u.activeElement,_=[...((v=this.shadowRoot)==null?void 0:v.querySelectorAll('[part="tab"]'))??[]].indexOf(d);_!==-1&&this.activate(_);return}default:return}this.activate(t),this.updateComplete.then(()=>{var d,l;(l=(d=this.shadowRoot)==null?void 0:d.querySelectorAll('[part="tab"]')[t])==null||l.focus()})}_renderTabs(){const e=this._uid;return r`
            <div
                part="tab-list"
                role="tablist"
                aria-label="${this.tablistLabel||A}"
                @keydown=${this.onKeyDown}
            >
                ${this._tabs.map((a,t)=>r`
                    <button
                        part="tab"
                        role="tab"
                        id="hyperion-tab-${t}-${e}"
                        aria-selected="${t===this._activeIndex}"
                        aria-controls="hyperion-panel-${e}"
                        tabindex="${t===this._activeIndex?"0":"-1"}"
                        @click=${()=>this.activate(t)}
                    >${g(a)}</button>
                `)}
            </div>
            <div
                part="panel"
                role="tabpanel"
                id="hyperion-panel-${e}"
                aria-labelledby="hyperion-tab-${this._activeIndex}-${e}"
            >
                ${this._tabs.map((a,t)=>r`<slot name="tab-${t}"></slot>`)}
            </div>
        `}_renderAccordion(){const e=this._uid;return r`
            <div part="accordion">
                ${this._tabs.map((a,t)=>r`
                    <div part="accordion-item">
                        <div part="accordion-heading" role="heading" aria-level="2">
                            <button
                                type="button"
                                part="accordion-header"
                                id="hyperion-tab-${t}-${e}"
                                aria-expanded="${this._open.has(t)}"
                                aria-controls="hyperion-panel-${t}-${e}"
                                @click=${()=>this._toggle(t)}
                            >
                                <span>${g(a)}</span>
                                <svg part="accordion-icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false">
                                    <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z" clip-rule="evenodd"/>
                                </svg>
                            </button>
                        </div>
                        <div part="accordion-panel" id="hyperion-panel-${t}-${e}">
                            <slot name="tab-${t}"></slot>
                        </div>
                    </div>
                `)}
            </div>
        `}render(){return r`
            ${this._accordion?this._renderAccordion():this._renderTabs()}
            <slot @slotchange=${this.onSlotChange}></slot>
        `}}s(b,"properties",{tablistLabel:{type:String,attribute:"tablist-label"},accordionBelow:{type:String,attribute:"accordion-below"},_activeIndex:{state:!0},_tabs:{state:!0},_accordion:{state:!0},_open:{state:!0}}),s(b,"styles",[y`
        :host {
            --tabs-background: rgb(var(--color-surface));
            --tabs-border-color: rgb(var(--color-subtle));
            --tabs-active-color: rgb(var(--color-primary));
            --tabs-text-color: rgb(var(--color-secondary));
            --tabs-heading-color: rgb(var(--color-heading));
            --tabs-header-padding: 0.75rem 1rem;
            display: block;
        }

        [part="tab-list"] {
            display: flex;
            /* Narrower than the labels (three tabs at 320px) the strip wraps
               instead of widening the page: a tab is never split over two
               lines, a row is. The skeleton strip (product/view.phtml) wraps
               the same way. */
            flex-wrap: wrap;
            border-block-end: 1px solid var(--tabs-border-color);
            background: var(--tabs-background);
        }

        [part="tab"] {
            background: transparent;
            border: none;
            border-block-end: 2px solid transparent;
            color: var(--tabs-text-color);
            cursor: pointer;
            padding: var(--tabs-header-padding);
            margin-block-end: -1px;
            /* The page's font, not the UA button font: the server rendered strip
               skeleton (product/view.phtml) must measure the same (CLS). */
            font: inherit;
            line-height: 1.5;
            white-space: nowrap;
        }

        [part="tab"][aria-selected="true"] {
            color: var(--tabs-active-color);
            border-block-end-color: var(--tabs-active-color);
        }

        [part="tab"]:focus-visible,
        [part="accordion-header"]:focus-visible {
            outline: 2px solid var(--tabs-active-color);
            outline-offset: 2px;
        }

        [part="panel"] {
            padding: 1rem 0;
        }

        /* Accordion: one disclosure per tab, a rule under each item. The
           header is 48px high (24px line, 12px above and below); its end
           keeps 2rem for the chevron, so a long label wraps at the same
           width as the phone skeleton of product/view.phtml. */
        [part="accordion-item"] {
            border-block-end: 1px solid var(--tabs-border-color);
        }

        [part="accordion-heading"] {
            margin: 0;
        }

        [part="accordion-header"] {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            inline-size: 100%;
            min-block-size: 3rem;
            padding: 0.75rem 0;
            border: none;
            background: transparent;
            color: var(--tabs-heading-color);
            cursor: pointer;
            font: inherit;
            font-weight: 600;
            line-height: 1.5;
            text-align: start;
        }

        [part="accordion-icon"] {
            flex: none;
            inline-size: 1.25rem;
            block-size: 1.25rem;
            color: var(--tabs-text-color);
            transition: rotate var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }

        [aria-expanded="true"] > [part="accordion-icon"] {
            rotate: 180deg;
        }

        /* An open panel ends with 1rem before the rule; a closed one is an
           empty box (no padding), so the items stay 49px apart. */
        ::slotted(hyperion-tab:not([hidden])) {
            padding-block-end: 1rem;
        }

        @media (forced-colors: active) {
            [part="tab"][aria-selected="true"] {
                border-block-end-color: Highlight;
            }
        }
    `,x]);const L=[["hyperion-tab",p],["hyperion-tabs",b]];var f;const M=((f=window.hyperion)==null?void 0:f.define)??((o,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([o,e]));var h,m;for(const[o,e]of L)!((m=(h=window.hyperion)==null?void 0:h.isClaimed)!=null&&m.call(h,o))&&!customElements.get(o)&&M(o,e);
//# sourceMappingURL=hyperion-tabs.C1U6f8sA.js.map
