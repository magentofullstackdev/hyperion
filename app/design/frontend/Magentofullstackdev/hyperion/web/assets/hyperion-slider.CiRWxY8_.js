var v=Object.defineProperty;var g=(i,s,t)=>s in i?v(i,s,{enumerable:!0,configurable:!0,writable:!0,value:t}):i[s]=t;var o=(i,s,t)=>g(i,typeof s!="symbol"?s+"":s,t);import{a as w,i as m,A as l,b as a}from"./entry.BL9gg9Ic.js";import{r as x,p as c}from"./header.CLxed3OQ.js";const b=["pointerdown","keydown","focusin"],u={fromAttribute:i=>i!==null&&i!=="false"&&i!=="0",toAttribute:i=>i?"true":"false"};class h extends w{constructor(){super();o(this,"_updateAutoplay",()=>{this._autoplayWanted&&this._onScreen&&this._slideCount>1&&this.ownerDocument.visibilityState!=="hidden"?this._startAutoplay():this._stopAutoplay()});o(this,"_onInteraction",t=>{t.composedPath().some(e=>{var r;return((r=e==null?void 0:e.getAttribute)==null?void 0:r.call(e,"part"))==="autoplay-toggle"})||!this.autoplay||this._paused||(this._paused=!0,this._updateAutoplay())});o(this,"_onClickCapture",t=>{this._suppressClick&&(this._suppressClick=!1,t.preventDefault(),t.stopPropagation())});this.autoplay=!1,this.autoplayInterval=5e3,this.showArrows=!0,this.showDots=!1,this.loop=!0,this.fade=!1,this.prevLabel="Previous slide",this.nextLabel="Next slide",this.dotLabel="Go to slide",this.label="",this.roledescriptionLabel="carousel",this.slideLabel="%1 of %2",this.pauseLabel="Stop automatic slide show",this.playLabel="Start automatic slide show",this._currentIndex=0,this._slideCount=0,this._paused=!1,this._onScreen=!0,this._autoplayTimer=null,this._pointerStartX=null,this._suppressClick=!1,this._visibilityObserver=null}connectedCallback(){super.connectedCallback(),this._readPageBuilderSettings(),this.hasAttribute("role")||this.setAttribute("role","region");for(const t of b)this.addEventListener(t,this._onInteraction);this.addEventListener("click",this._onClickCapture,!0),this.ownerDocument.addEventListener("visibilitychange",this._updateAutoplay),this.autoplay&&typeof IntersectionObserver=="function"&&(this._visibilityObserver=new IntersectionObserver(t=>{this._onScreen=t[t.length-1].isIntersecting,this._updateAutoplay()}),this._visibilityObserver.observe(this)),this._updateAutoplay()}disconnectedCallback(){var t;super.disconnectedCallback(),this._stopAutoplay(),(t=this._visibilityObserver)==null||t.disconnect(),this._visibilityObserver=null;for(const e of b)this.removeEventListener(e,this._onInteraction);this.removeEventListener("click",this._onClickCapture,!0),this.ownerDocument.removeEventListener("visibilitychange",this._updateAutoplay)}willUpdate(t){if(t.has("roledescriptionLabel")){const e=(this.roledescriptionLabel||"").trim();e?this.setAttribute("aria-roledescription",e):this.removeAttribute("aria-roledescription")}if(t.has("label")){const e=(this.label||"").trim();e?this.setAttribute("aria-label",e):t.get("label")&&this.removeAttribute("aria-label")}t.has("slideLabel")&&this._syncSlides()}firstUpdated(){this.onSlotChange()}_readPageBuilderSettings(){const t=this.dataset;"autoplay"in t&&(this.autoplay=t.autoplay==="true"),Number(t.autoplaySpeed)>0&&(this.autoplayInterval=Number(t.autoplaySpeed)),"fade"in t&&(this.fade=t.fade==="true"),"infiniteLoop"in t&&(this.loop=t.infiniteLoop==="true"),"showArrows"in t&&(this.showArrows=t.showArrows==="true"),"showDots"in t&&(this.showDots=t.showDots==="true")}get _autoplayWanted(){return this.autoplay&&!this._paused&&!c()}_toggleAutoplay(){this._paused=!this._paused,this._updateAutoplay()}_startAutoplay(){this._autoplayTimer||c()||(this._autoplayTimer=setInterval(()=>{if(!this.loop&&this._currentIndex>=this._slideCount-1){this._stopAutoplay();return}this.next()},this.autoplayInterval))}_stopAutoplay(){this._autoplayTimer&&(clearInterval(this._autoplayTimer),this._autoplayTimer=null)}onSlotChange(){this._slideCount=this.children.length,this._currentIndex>=this._slideCount&&this._slideCount>0&&(this._currentIndex=0),this._syncSlides(),this._updateAutoplay()}_syncSlides(){const t=Array.from(this.children),e=this.slideLabel||"%1 of %2";t.forEach((r,p)=>{const d=p===this._currentIndex;r.toggleAttribute("data-hyperion-active",d),r.toggleAttribute("inert",!d),r.hasAttribute("role")||r.setAttribute("role","group"),r.setAttribute("aria-label",e.replace("%1",String(p+1)).replace("%2",String(t.length)))})}goTo(t){if(!(!this._slideCount||t===this._currentIndex)){if(t<0||t>=this._slideCount){if(!this.loop)return;t=(t+this._slideCount)%this._slideCount}this._currentIndex=t,this._syncSlides(),this._emitChange()}}prev(){this.goTo(this._currentIndex-1)}next(){this.goTo(this._currentIndex+1)}_emitChange(){this.dispatchEvent(new CustomEvent("hyperion-slide-change",{bubbles:!0,composed:!0,detail:{index:this._currentIndex}}))}_onPointerDown(t){var e,r;if(!(t.button!==void 0&&t.button!==0)){this._suppressClick=!1,this._pointerStartX=t.clientX;try{(r=(e=t.currentTarget)==null?void 0:e.setPointerCapture)==null||r.call(e,t.pointerId)}catch{}}}_onPointerUp(t){if(this._pointerStartX===null)return;const e=t.clientX-this._pointerStartX;this._pointerStartX=null,!(Math.abs(e)<50)&&(this._suppressClick=!0,e<0?this.next():this.prev())}_onPointerMove(t){this._pointerStartX!==null&&t.preventDefault()}_renderArrows(){if(!this.showArrows||this._slideCount<2)return l;const t=!this.loop&&this._currentIndex===0,e=!this.loop&&this._currentIndex===this._slideCount-1;return a`
            <button
                part="prev-button"
                type="button"
                aria-label="${this.prevLabel}"
                ?disabled=${t}
                @click=${this.prev}
            >&#8249;</button>
            <button
                part="next-button"
                type="button"
                aria-label="${this.nextLabel}"
                ?disabled=${e}
                @click=${this.next}
            >&#8250;</button>
        `}_renderAutoplayToggle(){return!this.autoplay||this._slideCount<2?l:a`
            <button
                part="autoplay-toggle"
                type="button"
                aria-label="${this._paused?this.playLabel:this.pauseLabel}"
                @click=${this._toggleAutoplay}
            >${this._paused?a`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"></path></svg>`:a`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"></path></svg>`}</button>
        `}_renderDots(){return this._dotsVisible?Array.from({length:this._slideCount},(t,e)=>a`
            <button
                part="dot"
                type="button"
                aria-label="${this.dotLabel?`${this.dotLabel} ${e+1}`:e+1}"
                aria-current="${e===this._currentIndex?"true":"false"}"
                @click=${()=>this.goTo(e)}
            ></button>
        `):l}get _dotsVisible(){return this.showDots&&this._slideCount>1}render(){const t=this._currentIndex*100;return a`
            <div part="viewport">
                <div
                    part="track"
                    style="transform: translateX(-${t}%);"
                    aria-live="${this._autoplayWanted?"off":"polite"}"
                    @pointerdown=${this._onPointerDown}
                    @pointermove=${this._onPointerMove}
                    @pointerup=${this._onPointerUp}
                    @pointercancel=${()=>{this._pointerStartX=null}}
                >
                    <slot @slotchange=${this.onSlotChange}></slot>
                </div>
                ${this._renderArrows()}
                ${this._renderAutoplayToggle()}
            </div>
            <div part="dots" ?hidden=${!this._dotsVisible}>${this._renderDots()}</div>
        `}}o(h,"properties",{autoplay:{type:Boolean,reflect:!0},autoplayInterval:{type:Number,attribute:"autoplay-interval",reflect:!0},showArrows:{attribute:"show-arrows",converter:u},showDots:{attribute:"show-dots",converter:u},loop:{converter:u},fade:{type:Boolean,reflect:!0},prevLabel:{type:String,attribute:"prev-label"},nextLabel:{type:String,attribute:"next-label"},dotLabel:{type:String,attribute:"dot-label"},label:{type:String},roledescriptionLabel:{type:String,attribute:"roledescription-label"},slideLabel:{type:String,attribute:"slide-label"},pauseLabel:{type:String,attribute:"pause-label"},playLabel:{type:String,attribute:"play-label"},_currentIndex:{state:!0},_slideCount:{state:!0},_paused:{state:!0}}),o(h,"styles",[m`
        :host {
            --slide-gap: 0px;
            --slide-transition-duration: var(--hyperion-motion-slow);
            --slider-button-background: rgb(var(--color-surface-raised));
            --slider-button-color: rgb(var(--color-primary));
            --slider-button-focus-ring: rgb(var(--color-primary));
            --slider-dot-color: rgb(var(--color-field));
            --slider-dot-active-color: rgb(var(--color-primary));
            display: block;
            position: relative;
        }

        /* min-height set on the host (PageBuilder writes it there) has to
           reach the slides: each level hands it down. */
        [part="viewport"] {
            min-height: inherit;
            overflow: hidden;
            position: relative;
        }

        [part="track"] {
            display: flex;
            gap: var(--slide-gap);
            min-height: inherit;
            transition: transform var(--slide-transition-duration) var(--hyperion-ease-standard);
            will-change: transform;
            /* Vertical pans scroll the page; horizontal ones are the swipe,
               which the browser would otherwise cancel after a few pixels. */
            touch-action: pan-y;
        }

        slot {
            min-height: inherit;
        }

        ::slotted(*) {
            box-sizing: border-box;
            flex-shrink: 0;
            min-width: 100%;
            width: 100%;
        }

        :host([fade]) [part="track"] {
            display: grid;
            transform: none !important;
        }

        :host([fade]) ::slotted(*) {
            grid-area: 1 / 1;
            opacity: 0;
            transition: opacity var(--slide-transition-duration) var(--hyperion-ease-standard), visibility var(--slide-transition-duration);
            visibility: hidden;
        }

        :host([fade]) ::slotted([data-hyperion-active]) {
            opacity: 1;
            visibility: visible;
        }

        [part="prev-button"],
        [part="next-button"] {
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            background: var(--slider-button-background);
            color: var(--slider-button-color);
            border: none;
            cursor: pointer;
            padding: 0.5rem 0.75rem;
            font-size: 1.5rem;
            line-height: 1;
            z-index: 10;
        }

        [part="prev-button"]:disabled,
        [part="next-button"]:disabled {
            cursor: default;
            opacity: 0.35;
        }

        [part="prev-button"]:focus-visible,
        [part="next-button"]:focus-visible,
        [part="dot"]:focus-visible,
        [part="autoplay-toggle"]:focus-visible {
            outline: 2px solid var(--slider-button-focus-ring);
            outline-offset: 2px;
        }

        [part="prev-button"] { left: 0; }
        [part="next-button"] { right: 0; }

        [part="autoplay-toggle"] {
            position: absolute;
            inset-block-start: 0.5rem;
            inset-inline-end: 0.5rem;
            z-index: 11;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            inline-size: 2rem;
            block-size: 2rem;
            padding: 0;
            border: none;
            border-radius: 9999px;
            background: var(--slider-button-background);
            color: var(--slider-button-color);
            cursor: pointer;
        }

        [part="autoplay-toggle"] svg {
            inline-size: 1rem;
            block-size: 1rem;
            fill: currentColor;
        }

        [part="dots"] {
            display: flex;
            gap: 10px;
            justify-content: center;
            padding: 15px 0;
        }

        [part="dots"][hidden] {
            display: none;
        }

        /* A dot fills the content box only, the current one the whole button:
           the size tells them apart without the color, and every button keeps
           its box when the current one changes. */
        [part="dot"] {
            background: var(--slider-dot-color) content-box;
            border: 0;
            border-radius: 9999px;
            cursor: pointer;
            box-sizing: border-box;
            height: 14px;
            padding: 3px;
            width: 14px;
        }

        [part="dot"][aria-current="true"] {
            background: var(--slider-dot-active-color);
        }
    `,x]);const y="hyperion-slider";var _;const A=((_=window.hyperion)==null?void 0:_.define)??((i,s)=>(window.hyperionQueue=window.hyperionQueue||[]).push([i,s]));var n,f;(f=(n=window.hyperion)==null?void 0:n.isClaimed)!=null&&f.call(n,y)||A(y,h);
//# sourceMappingURL=hyperion-slider.CiRWxY8_.js.map
