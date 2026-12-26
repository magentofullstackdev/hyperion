var L=Object.defineProperty;var S=(o,n,t)=>n in o?L(o,n,{enumerable:!0,configurable:!0,writable:!0,value:t}):o[n]=t;var h=(o,n,t)=>S(o,typeof n!="symbol"?n+"":n,t);import{a as C,i as R,A as d,b as p}from"./entry.BL9gg9Ic.js";import{r as T,a as g,p as _}from"./header.CLxed3OQ.js";const m={fromAttribute:o=>o!==null&&o!=="false"&&o!=="0",toAttribute:o=>o?"true":"false"};class y extends C{constructor(){super();h(this,"_onPointerEnter",()=>{this._hovered=!0,this._updateAutoplay()});h(this,"_onPointerLeave",()=>{this._hovered=!1,this._updateAutoplay()});h(this,"_onFocusIn",t=>{var e,i;this._focusWithin=((i=(e=t.composedPath()[0])==null?void 0:e.getAttribute)==null?void 0:i.call(e,"part"))!=="autoplay-toggle",this._updateAutoplay()});h(this,"_onFocusOut",t=>{var i;const e=t.relatedTarget;this._updateInert(e),!(e&&(this.contains(e)||(i=this.shadowRoot)!=null&&i.contains(e)))&&(this._focusWithin=!1,this._updateAutoplay())});h(this,"_updateAutoplay",()=>{this._autoplayWanted&&!this._hovered&&!this._focusWithin&&this._onScreen&&this.ownerDocument.visibilityState!=="hidden"?this._startAutoplay():this._stopAutoplay()});this.autoplay=!1,this.autoplayInterval=4e3,this.showArrows=!0,this.showDots=!1,this.loop=!0,this.label="",this.roledescriptionLabel="carousel",this.prevLabel="Previous slide",this.nextLabel="Next slide",this.dotLabel="Go to page",this.pauseLabel="Stop automatic slide show",this.playLabel="Start automatic slide show",this._pageCount=1,this._currentPage=0,this._atLeft=!0,this._atRight=!1,this._paused=!1,this._hovered=!1,this._focusWithin=!1,this._onScreen=!0,this._autoplayTimer=null,this._resizeObserver=null,this._visibilityObserver=null}connectedCallback(){super.connectedCallback(),this._readPageBuilderSettings(),this.hasAttribute("role")||this.setAttribute("role","region"),this.addEventListener("focusin",this._onFocusIn),this.addEventListener("focusout",this._onFocusOut),this.renderRoot.addEventListener("focusin",this._onFocusIn),this.ownerDocument.addEventListener("visibilitychange",this._updateAutoplay),this.autoplay&&typeof IntersectionObserver=="function"&&(this._visibilityObserver=new IntersectionObserver(t=>{this._onScreen=t[t.length-1].isIntersecting,this._updateAutoplay()}),this._visibilityObserver.observe(this)),this._updateAutoplay(),this.hasUpdated&&this._observeTrack()}disconnectedCallback(){var t,e,i;super.disconnectedCallback(),this._stopAutoplay(),(t=this._resizeObserver)==null||t.disconnect(),this._resizeObserver=null,(e=this._visibilityObserver)==null||e.disconnect(),this._visibilityObserver=null,this._hovered=!1,this._focusWithin=!1,this.removeEventListener("focusin",this._onFocusIn),this.removeEventListener("focusout",this._onFocusOut),(i=this.renderRoot)==null||i.removeEventListener("focusin",this._onFocusIn),this.ownerDocument.removeEventListener("visibilitychange",this._updateAutoplay)}firstUpdated(){this._observeTrack()}_observeTrack(){var t;if(typeof ResizeObserver=="function"&&this._track){(t=this._resizeObserver)==null||t.disconnect(),this._resizeObserver=new ResizeObserver(()=>this._measure()),this._resizeObserver.observe(this._track);return}this._measure()}willUpdate(t){if(t.has("roledescriptionLabel")){const e=(this.roledescriptionLabel||"").trim();e?this.setAttribute("aria-roledescription",e):this.removeAttribute("aria-roledescription")}if(t.has("label")){const e=(this.label||"").trim();e?this.setAttribute("aria-label",e):t.get("label")&&this.removeAttribute("aria-label")}}updated(t){var e;if(t.has("_atLeft")||t.has("_atRight")){const i=(e=this.shadowRoot)==null?void 0:e.activeElement;if(i!=null&&i.disabled){const r=this.shadowRoot.querySelector(i.getAttribute("part")==="prev-button"?'[part="next-button"]':'[part="prev-button"]');r&&!r.disabled&&r.focus({preventScroll:!0})}}}_readPageBuilderSettings(){const e=(this.closest('[data-content-type="products"]')??this).dataset;if("autoplay"in e&&(this.autoplay=e.autoplay==="true"),Number(e.autoplaySpeed)>0&&(this.autoplayInterval=Number(e.autoplaySpeed)),"infiniteLoop"in e&&(this.loop=e.infiniteLoop==="true"),"showArrows"in e&&(this.showArrows=e.showArrows==="true"),"showDots"in e&&(this.showDots=e.showDots==="true"),!("carouselMode"in e))return;const i=e.carouselMode==="continuous";if(this.toggleAttribute("data-continuous",i),!i){this.style.removeProperty("--carousel-center-padding");return}this.loop=!0,e.centerPadding&&this.style.setProperty("--carousel-center-padding",e.centerPadding)}_page(){var v;const t=this._track,e=getComputedStyle(t),i=c=>parseFloat(e.getPropertyValue(c))||0,r=i("padding-inline-start")+i("padding-inline-end"),s=i("column-gap"),l=Math.max(1,t.getBoundingClientRect().width-r),a=((v=t.querySelector("slot"))==null?void 0:v.assignedElements())??[];let u=0;if(a.length>0){const c=a[0].getBoundingClientRect(),b=a[a.length-1].getBoundingClientRect();u=Math.max(c.right,b.right)-Math.min(c.left,b.left)}return{gap:s,view:l,step:l+s,content:u}}_measure(){const t=this._track;if(!t||!t.clientWidth)return;const{gap:e,step:i,content:r}=this._page();this._pageCount=Math.max(1,Math.ceil((r+e-1)/i)),this._onScroll(),this._placeArrows()}_direction(){return getComputedStyle(this).direction==="rtl"?-1:1}_ends(){var l;const t=this._track,e=((l=t==null?void 0:t.querySelector("slot"))==null?void 0:l.assignedElements())??[];if(!t||!t.clientWidth||e.length===0)return{left:!0,right:!0};const i=t.getBoundingClientRect(),r=e[0].getBoundingClientRect(),s=e[e.length-1].getBoundingClientRect();return{left:Math.min(r.left,s.left)>=i.left-1,right:Math.max(r.right,s.right)<=i.right+1}}_onScroll(){const t=this._track;if(!t||!t.clientWidth)return;const e=this._ends();this._atLeft=e.left,this._atRight=e.right;const i=this._direction()>0?e.right:e.left;this._currentPage=i?this._pageCount-1:Math.min(this._pageCount-1,Math.round(Math.abs(t.scrollLeft)/this._page().step)),this._updateInert()}_updateInert(t=this.ownerDocument.activeElement){var l;const e=this._track,i=((l=e==null?void 0:e.querySelector("slot"))==null?void 0:l.assignedElements())??[];if(!e||!e.clientWidth||i.length===0)return;const r=e.getBoundingClientRect(),s=this.hasAttribute("data-continuous");for(const a of i){const u=a.getBoundingClientRect(),c=u.right>r.left+1&&u.left<r.right-1&&(u.left<r.left-1||u.right>r.right+1)&&!(t instanceof Node&&a.contains(t)),b=c&&!s,w=c&&s;a.hasAttribute("inert")!==b&&a.toggleAttribute("inert",b),a.hasAttribute("data-peeking")!==w&&a.toggleAttribute("data-peeking",w)}}_placeArrows(){var s;const t=(s=this.shadowRoot)==null?void 0:s.querySelector('[part="prev-button"]');if(!t)return;const e=t.offsetWidth||44,i=this.getBoundingClientRect(),r=this.ownerDocument.documentElement.getBoundingClientRect().width;this.toggleAttribute("data-arrows-outside",i.left>=e&&r-i.right>=e)}_goToPage(t){const e=this._track;e&&(this._stopForGood(),e.scrollTo({left:this._direction()*t*this._page().step,behavior:g()}))}get _track(){var t;return(t=this.shadowRoot)==null?void 0:t.querySelector('[part="track"]')}get _autoplayWanted(){return this.autoplay&&!this._paused&&!_()}_startAutoplay(){this._autoplayTimer||_()||(this._autoplayTimer=setInterval(()=>{const t=this._track;if(!t)return;const e=this._direction(),i=this._ends();if(e>0?i.right:i.left){if(!this.loop){this._stopAutoplay();return}t.scrollTo({left:0,behavior:g()})}else t.scrollBy({left:e*this._itemWidth(),behavior:g()})},this.autoplayInterval))}_stopAutoplay(){this._autoplayTimer&&(clearInterval(this._autoplayTimer),this._autoplayTimer=null)}_stopForGood(){!this.autoplay||this._paused||(this._paused=!0,this._updateAutoplay())}_toggleAutoplay(){this._paused=!this._paused,this._updateAutoplay()}_itemWidth(){var i,r;const t=this._track,e=((i=t==null?void 0:t.querySelector("slot"))==null?void 0:i.assignedElements())??[];if(e.length>1){const s=Math.abs(e[1].getBoundingClientRect().left-e[0].getBoundingClientRect().left);if(s>0)return s}return((r=e[0])==null?void 0:r.getBoundingClientRect().width)||(t==null?void 0:t.clientWidth)||200}_prev(){const t=this._track;if(t){if(this._stopForGood(),this._ends().left){this.loop&&t.scrollTo({left:this._direction()>0?t.scrollWidth:0,behavior:g()});return}t.scrollBy({left:-this._page().step,behavior:g()})}}_next(){const t=this._track;if(t){if(this._stopForGood(),this._ends().right){this.loop&&t.scrollTo({left:this._direction()>0?0:-t.scrollWidth,behavior:g()});return}t.scrollBy({left:this._page().step,behavior:g()})}}_renderArrows(){if(!this.showArrows)return d;const t=!this.loop&&this._atLeft,e=!this.loop&&this._atRight;return p`
            <button
                part="prev-button"
                type="button"
                aria-label="${this.prevLabel}"
                ?disabled=${t}
                aria-hidden=${t?"true":d}
                @click=${this._prev}
            >&#8249;</button>
            <button
                part="next-button"
                type="button"
                aria-label="${this.nextLabel}"
                ?disabled=${e}
                aria-hidden=${e?"true":d}
                @click=${this._next}
            >&#8250;</button>
        `}get _toggleVisible(){return this.autoplay&&this._pageCount>1&&!_()}_renderAutoplayToggle(){return this._toggleVisible?p`
            <button
                part="autoplay-toggle"
                type="button"
                aria-label="${this._paused?this.playLabel:this.pauseLabel}"
                @click=${this._toggleAutoplay}
            >${this._paused?p`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"></path></svg>`:p`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"></path></svg>`}</button>
        `:d}_renderDots(){return this._dotsVisible?Array.from({length:this._pageCount},(t,e)=>p`
            <button
                part="dot"
                type="button"
                aria-label="${this.dotLabel?`${this.dotLabel} ${e+1}`:e+1}"
                aria-current="${e===this._currentPage?"true":"false"}"
                @click=${()=>this._goToPage(e)}
            ></button>
        `):d}get _dotsVisible(){return this.showDots&&this._pageCount>1}get _fade(){return!this._atLeft&&!this._atRight?"both":this._atLeft?this._atRight?d:"right":"left"}render(){return p`
            ${this._toggleVisible?p`<div part="controls">${this._renderAutoplayToggle()}</div>`:d}
            <div part="viewport" @pointerenter=${this._onPointerEnter} @pointerleave=${this._onPointerLeave}>
                <div part="track" data-fade=${this._fade} @scroll=${this._onScroll}>
                    <slot @slotchange=${this._measure}></slot>
                </div>
                ${this._renderArrows()}
            </div>
            <div part="dots" ?hidden=${!this._dotsVisible}>${this._renderDots()}</div>
        `}}h(y,"properties",{autoplay:{type:Boolean,reflect:!0},autoplayInterval:{type:Number,attribute:"autoplay-interval",reflect:!0},showArrows:{attribute:"show-arrows",converter:m},showDots:{attribute:"show-dots",converter:m},loop:{converter:m},label:{type:String},roledescriptionLabel:{type:String,attribute:"roledescription-label"},prevLabel:{type:String,attribute:"prev-label"},nextLabel:{type:String,attribute:"next-label"},dotLabel:{type:String,attribute:"dot-label"},pauseLabel:{type:String,attribute:"pause-label"},playLabel:{type:String,attribute:"play-label"},_pageCount:{state:!0},_currentPage:{state:!0},_atLeft:{state:!0},_atRight:{state:!0},_paused:{state:!0}}),h(y,"styles",[R`
        :host {
            /* Items per viewport size -- overridable per-instance with
               style="--items-base: 1; --items-sm: 2;" if a usage
               needs a different ramp. The CSS-var approach keeps the
               component declarative without growing the JS API
               surface (no extra attributes, no Lit re-renders on
               viewport change). */
            --items-base: 2; /* < 640 px */
            --items-sm: 3; /* >= 640 px (Tailwind sm) */
            --items-lg: 4; /* >= 1024 px (Tailwind lg) */
            --items-xl: 5; /* >= 1280 px (Tailwind xl) -- max */

            --carousel-gap: 16px;
            --carousel-button-background: rgb(var(--color-surface-raised));
            --carousel-button-color: rgb(var(--color-primary));
            --carousel-dot-color: rgb(var(--color-field));
            --carousel-dot-active-color: rgb(var(--color-primary));
            --carousel-center-padding: 0px;
            --carousel-fade: 2rem;
            --carousel-arrow-size: 2.75rem;

            /* Active items-per-view, set by media queries below. The
               width formula divides the available track width minus
               the inter-item gaps by the count. Resulting item width
               adjusts smoothly to the viewport. */
            --items-per-view: var(--items-base);

            /* Continuous mode shows one item fewer per view: that room goes
               to the two neighbors that peek in through the center padding. */
            --items-peek: 0;
            --items-shown: max(1, var(--items-per-view) - var(--items-peek));

            display: block;
            position: relative;
        }

        :host([data-continuous]) {
            --items-peek: 1;
        }

        @media (min-width: 640px) {
            :host { --items-per-view: var(--items-sm); }
        }
        @media (min-width: 1024px) {
            :host { --items-per-view: var(--items-lg); }
            /* Set by the component when the page has room beside the track:
               the arrows move out of it, the track keeps its width. */
            :host([data-arrows-outside]) { --carousel-arrow-outset: var(--carousel-arrow-size); }
        }
        @media (min-width: 1280px) {
            :host { --items-per-view: var(--items-xl); }
        }

        /* position: relative makes the track the containing block of
           absolutely positioned descendants (sr-only labels in the cards);
           otherwise they are laid out against the host, escape the scroll
           clipping and widen the whole page. */
        [part="track"] {
            position: relative;
            display: flex;
            gap: var(--carousel-gap);
            overflow-x: auto;
            padding-inline: var(--carousel-center-padding);
            scroll-behavior: smooth;
            scroll-padding-inline: var(--carousel-center-padding);
            scroll-snap-type: x mandatory;
            scrollbar-width: none; /* Firefox */
        }

        [part="track"]::-webkit-scrollbar {
            display: none;
        }

        /* Edge cue: the edge with items behind it fades out. */
        [part="track"][data-fade="right"] {
            mask-image: linear-gradient(to right, black calc(100% - var(--carousel-fade)), transparent);
        }
        [part="track"][data-fade="left"] {
            mask-image: linear-gradient(to left, black calc(100% - var(--carousel-fade)), transparent);
        }
        [part="track"][data-fade="both"] {
            mask-image: linear-gradient(to right, transparent, black var(--carousel-fade), black calc(100% - var(--carousel-fade)), transparent);
        }

        ::slotted(*) {
            /* (track width - total gaps) / items shown. The (n - 1) gap
               count makes the math correct regardless of how many items
               the slot ends up with. The size is the flex basis, never a
               width: a width the page gives a slide (a product card is
               full width in its grid) outranks a slotted rule, and the
               basis of a flex item outranks that width. */
            flex: 0 0 calc(
                (100% - var(--carousel-gap) * (var(--items-shown) - 1))
                / var(--items-shown)
            );
            /* Wide content that cannot break (a bare image with a width)
               must not raise the slide above its basis. */
            min-width: 0;
            scroll-snap-align: start;
            scroll-snap-stop: normal;
        }

        /* A neighbor peeking in (continuous mode) is out of the pointer's
           reach only: it stays a Tab stop. */
        ::slotted([data-peeking]) {
            pointer-events: none;
        }

        [part="viewport"] {
            position: relative;
        }

        [part="prev-button"],
        [part="next-button"] {
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: var(--carousel-arrow-size);
            height: var(--carousel-arrow-size);
            background: var(--carousel-button-background);
            color: var(--carousel-button-color);
            border: none;
            border-radius: 9999px;
            cursor: pointer;
            padding: 0;
            font-size: 1.5rem;
            line-height: 1;
            z-index: 10;
        }

        [part="prev-button"][disabled],
        [part="next-button"][disabled] {
            visibility: hidden;
        }

        [part="prev-button"]:focus-visible,
        [part="next-button"]:focus-visible,
        [part="dot"]:focus-visible,
        [part="autoplay-toggle"]:focus-visible {
            outline: 2px solid var(--carousel-button-color);
            outline-offset: 2px;
        }

        [part="prev-button"] { left: calc(-1 * var(--carousel-arrow-outset, 0px)); }
        [part="next-button"] { right: calc(-1 * var(--carousel-arrow-outset, 0px)); }

        /* A touch screen swipes the track. */
        @media (pointer: coarse) {
            [part="prev-button"],
            [part="next-button"] {
                display: none;
            }
        }

        [part="controls"] {
            display: flex;
            justify-content: flex-end;
            padding-block-end: 0.5rem;
        }

        [part="autoplay-toggle"] {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            inline-size: var(--carousel-arrow-size);
            block-size: var(--carousel-arrow-size);
            padding: 0;
            border: none;
            border-radius: 9999px;
            background: var(--carousel-button-background);
            color: var(--carousel-button-color);
            cursor: pointer;
        }

        [part="autoplay-toggle"] svg {
            inline-size: 1rem;
            block-size: 1rem;
            fill: currentColor;
        }

        [part="dots"] {
            display: flex;
            flex-wrap: wrap;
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
            background: var(--carousel-dot-color) content-box;
            border: 0;
            border-radius: 9999px;
            cursor: pointer;
            box-sizing: border-box;
            height: 14px;
            padding: 3px;
            width: 14px;
        }

        [part="dot"][aria-current="true"] {
            background: var(--carousel-dot-active-color);
        }

        /* Forced colors drop the fills: the buttons get a boundary, the dots
           keep a system color, the current dot is Highlight with an outline
           (a fill alone is a weak cue on some contrast themes), and every
           focus ring is a thicker Highlight outline. */
        @media (forced-colors: active) {
            [part="prev-button"],
            [part="next-button"],
            [part="autoplay-toggle"] {
                outline: 1px solid ButtonText;
            }

            [part="dot"] {
                forced-color-adjust: none;
                background: CanvasText;
            }

            [part="dot"][aria-current="true"] {
                background: Highlight;
                outline: 1px solid Highlight;
                outline-offset: 2px;
            }

            [part="prev-button"]:focus-visible,
            [part="next-button"]:focus-visible,
            [part="autoplay-toggle"]:focus-visible,
            [part="dot"]:focus-visible {
                outline: 2px solid Highlight;
                outline-offset: 2px;
            }
        }
    `,T]);const x="hyperion-carousel";var k;const z=((k=window.hyperion)==null?void 0:k.define)??((o,n)=>(window.hyperionQueue=window.hyperionQueue||[]).push([o,n]));var f,A;(A=(f=window.hyperion)==null?void 0:f.isClaimed)!=null&&A.call(f,x)||z(x,y);
//# sourceMappingURL=hyperion-carousel.DdHGIMny.js.map
