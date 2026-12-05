var w=Object.defineProperty;var x=(s,a,t)=>a in s?w(s,a,{enumerable:!0,configurable:!0,writable:!0,value:t}):s[a]=t;var n=(s,a,t)=>x(s,typeof a!="symbol"?a+"":a,t);import{a as k,i as A,A as u,b as c}from"./entry.OlZXf8la.js";import{r as L,a as h,p as b}from"./header.9t6igDkP.js";const g={fromAttribute:s=>s!==null&&s!=="false"&&s!=="0",toAttribute:s=>s?"true":"false"};class f extends k{constructor(){super();n(this,"_onPointerEnter",()=>{this._hovered=!0,this._updateAutoplay()});n(this,"_onPointerLeave",()=>{this._hovered=!1,this._updateAutoplay()});n(this,"_onFocusIn",()=>{this._focusWithin=!0,this._updateAutoplay()});n(this,"_onFocusOut",t=>{var i;const e=t.relatedTarget;this._updateInert(e),!(e&&(this.contains(e)||(i=this.shadowRoot)!=null&&i.contains(e)))&&(this._focusWithin=!1,this._updateAutoplay())});n(this,"_updateAutoplay",()=>{this._autoplayWanted&&!this._hovered&&!this._focusWithin&&this._onScreen&&this.ownerDocument.visibilityState!=="hidden"?this._startAutoplay():this._stopAutoplay()});this.autoplay=!1,this.autoplayInterval=4e3,this.showArrows=!0,this.showDots=!1,this.loop=!0,this.label="",this.roledescriptionLabel="carousel",this.prevLabel="Previous slide",this.nextLabel="Next slide",this.dotLabel="Go to page",this.pauseLabel="Stop automatic slide show",this.playLabel="Start automatic slide show",this._pageCount=1,this._currentPage=0,this._atLeft=!0,this._atRight=!1,this._paused=!1,this._hovered=!1,this._focusWithin=!1,this._onScreen=!0,this._autoplayTimer=null,this._resizeObserver=null,this._visibilityObserver=null}connectedCallback(){super.connectedCallback(),this._readPageBuilderSettings(),this.hasAttribute("role")||this.setAttribute("role","region"),this.addEventListener("pointerenter",this._onPointerEnter),this.addEventListener("pointerleave",this._onPointerLeave),this.addEventListener("focusin",this._onFocusIn),this.addEventListener("focusout",this._onFocusOut),this.ownerDocument.addEventListener("visibilitychange",this._updateAutoplay),this.autoplay&&typeof IntersectionObserver=="function"&&(this._visibilityObserver=new IntersectionObserver(t=>{this._onScreen=t[t.length-1].isIntersecting,this._updateAutoplay()}),this._visibilityObserver.observe(this)),this._updateAutoplay()}disconnectedCallback(){var t,e;super.disconnectedCallback(),this._stopAutoplay(),(t=this._resizeObserver)==null||t.disconnect(),this._resizeObserver=null,(e=this._visibilityObserver)==null||e.disconnect(),this._visibilityObserver=null,this.removeEventListener("pointerenter",this._onPointerEnter),this.removeEventListener("pointerleave",this._onPointerLeave),this.removeEventListener("focusin",this._onFocusIn),this.removeEventListener("focusout",this._onFocusOut),this.ownerDocument.removeEventListener("visibilitychange",this._updateAutoplay)}firstUpdated(){if(typeof ResizeObserver=="function"&&this._track){this._resizeObserver=new ResizeObserver(()=>this._measure()),this._resizeObserver.observe(this._track);return}this._measure()}willUpdate(t){if(t.has("roledescriptionLabel")){const e=(this.roledescriptionLabel||"").trim();e?this.setAttribute("aria-roledescription",e):this.removeAttribute("aria-roledescription")}if(t.has("label")){const e=(this.label||"").trim();e?this.setAttribute("aria-label",e):t.get("label")&&this.removeAttribute("aria-label")}}updated(t){var e;if(t.has("_atLeft")||t.has("_atRight")){const i=(e=this.shadowRoot)==null?void 0:e.activeElement;if(i!=null&&i.disabled){const r=this.shadowRoot.querySelector(i.getAttribute("part")==="prev-button"?'[part="next-button"]':'[part="prev-button"]');r&&!r.disabled&&r.focus({preventScroll:!0})}}}_readPageBuilderSettings(){const e=(this.closest('[data-content-type="products"]')??this).dataset;"autoplay"in e&&(this.autoplay=e.autoplay==="true"),Number(e.autoplaySpeed)>0&&(this.autoplayInterval=Number(e.autoplaySpeed)),"infiniteLoop"in e&&(this.loop=e.infiniteLoop==="true"),"showArrows"in e&&(this.showArrows=e.showArrows==="true"),"showDots"in e&&(this.showDots=e.showDots==="true"),e.carouselMode==="continuous"&&(this.loop=!0,e.centerPadding&&this.style.setProperty("--carousel-center-padding",e.centerPadding))}_measure(){const t=this._track;!t||!t.clientWidth||(this._pageCount=Math.max(1,Math.ceil((t.scrollWidth-1)/t.clientWidth)),this._onScroll(),this._placeArrows())}_direction(){return getComputedStyle(this).direction==="rtl"?-1:1}_ends(){var l;const t=this._track,e=((l=t==null?void 0:t.querySelector("slot"))==null?void 0:l.assignedElements())??[];if(!t||!t.clientWidth||e.length===0)return{left:!0,right:!0};const i=t.getBoundingClientRect(),r=e[0].getBoundingClientRect(),o=e[e.length-1].getBoundingClientRect();return{left:Math.min(r.left,o.left)>=i.left-1,right:Math.max(r.right,o.right)<=i.right+1}}_onScroll(){const t=this._track;if(!t||!t.clientWidth)return;const e=this._ends();this._atLeft=e.left,this._atRight=e.right;const i=this._direction()>0?e.right:e.left;this._currentPage=i?this._pageCount-1:Math.round(Math.abs(t.scrollLeft)/t.clientWidth),this._updateInert()}_updateInert(t=this.ownerDocument.activeElement){var o;const e=this._track,i=((o=e==null?void 0:e.querySelector("slot"))==null?void 0:o.assignedElements())??[];if(!e||!e.clientWidth||i.length===0)return;const r=e.getBoundingClientRect();for(const l of i){const d=l.getBoundingClientRect(),v=d.right>r.left+1&&d.left<r.right-1&&(d.left<r.left-1||d.right>r.right+1)&&!(t instanceof Node&&l.contains(t));l.hasAttribute("inert")!==v&&l.toggleAttribute("inert",v)}}_placeArrows(){var o;const t=(o=this.shadowRoot)==null?void 0:o.querySelector('[part="prev-button"]');if(!t)return;const e=t.offsetWidth||44,i=this.getBoundingClientRect(),r=this.ownerDocument.documentElement.getBoundingClientRect().width;this.toggleAttribute("data-arrows-outside",i.left>=e&&r-i.right>=e)}_goToPage(t){const e=this._track;e&&(this._stopForGood(),e.scrollTo({left:this._direction()*t*e.clientWidth,behavior:h()}))}get _track(){var t;return(t=this.shadowRoot)==null?void 0:t.querySelector('[part="track"]')}get _autoplayWanted(){return this.autoplay&&!this._paused&&!b()}_startAutoplay(){this._autoplayTimer||b()||(this._autoplayTimer=setInterval(()=>{const t=this._track;if(!t)return;const e=this._direction(),i=this._ends();if(e>0?i.right:i.left){if(!this.loop){this._stopAutoplay();return}t.scrollTo({left:0,behavior:h()})}else t.scrollBy({left:e*this._itemWidth(),behavior:h()})},this.autoplayInterval))}_stopAutoplay(){this._autoplayTimer&&(clearInterval(this._autoplayTimer),this._autoplayTimer=null)}_stopForGood(){!this.autoplay||this._paused||(this._paused=!0,this._updateAutoplay())}_toggleAutoplay(){this._paused=!this._paused,this._updateAutoplay()}_itemWidth(){var i,r;const t=this._track,e=((i=t==null?void 0:t.querySelector("slot"))==null?void 0:i.assignedElements())??[];if(e.length>1){const o=Math.abs(e[1].getBoundingClientRect().left-e[0].getBoundingClientRect().left);if(o>0)return o}return((r=e[0])==null?void 0:r.getBoundingClientRect().width)||(t==null?void 0:t.clientWidth)||200}_prev(){const t=this._track;if(t){if(this._stopForGood(),this._ends().left){this.loop&&t.scrollTo({left:this._direction()>0?t.scrollWidth:0,behavior:h()});return}t.scrollBy({left:-t.clientWidth,behavior:h()})}}_next(){const t=this._track;if(t){if(this._stopForGood(),this._ends().right){this.loop&&t.scrollTo({left:this._direction()>0?0:-t.scrollWidth,behavior:h()});return}t.scrollBy({left:t.clientWidth,behavior:h()})}}_renderArrows(){if(!this.showArrows)return u;const t=!this.loop&&this._atLeft,e=!this.loop&&this._atRight;return c`
            <button
                part="prev-button"
                type="button"
                aria-label="${this.prevLabel}"
                ?disabled=${t}
                aria-hidden=${t?"true":u}
                @click=${this._prev}
            >&#8249;</button>
            <button
                part="next-button"
                type="button"
                aria-label="${this.nextLabel}"
                ?disabled=${e}
                aria-hidden=${e?"true":u}
                @click=${this._next}
            >&#8250;</button>
        `}_renderAutoplayToggle(){return!this.autoplay||b()?u:c`
            <button
                part="autoplay-toggle"
                type="button"
                aria-label="${this._paused?this.playLabel:this.pauseLabel}"
                @click=${this._toggleAutoplay}
            >${this._paused?c`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"></path></svg>`:c`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"></path></svg>`}</button>
        `}_renderDots(){return this._dotsVisible?Array.from({length:this._pageCount},(t,e)=>c`
            <button
                part="dot"
                type="button"
                aria-label="${this.dotLabel?`${this.dotLabel} ${e+1}`:e+1}"
                aria-current="${e===this._currentPage?"true":"false"}"
                @click=${()=>this._goToPage(e)}
            ></button>
        `):u}get _dotsVisible(){return this.showDots&&this._pageCount>1}get _fade(){return!this._atLeft&&!this._atRight?"both":this._atLeft?this._atRight?u:"right":"left"}render(){return c`
            ${this._renderAutoplayToggle()}
            <div part="viewport">
                <div part="track" data-fade=${this._fade} @scroll=${this._onScroll}>
                    <slot @slotchange=${this._measure}></slot>
                </div>
                ${this._renderArrows()}
            </div>
            <div part="dots" ?hidden=${!this._dotsVisible}>${this._renderDots()}</div>
        `}}n(f,"properties",{autoplay:{type:Boolean,reflect:!0},autoplayInterval:{type:Number,attribute:"autoplay-interval",reflect:!0},showArrows:{attribute:"show-arrows",converter:g},showDots:{attribute:"show-dots",converter:g},loop:{converter:g},label:{type:String},roledescriptionLabel:{type:String,attribute:"roledescription-label"},prevLabel:{type:String,attribute:"prev-label"},nextLabel:{type:String,attribute:"next-label"},dotLabel:{type:String,attribute:"dot-label"},pauseLabel:{type:String,attribute:"pause-label"},playLabel:{type:String,attribute:"play-label"},_pageCount:{state:!0},_currentPage:{state:!0},_atLeft:{state:!0},_atRight:{state:!0},_paused:{state:!0}}),n(f,"styles",[A`
        :host {
            /* Items per viewport size -- overridable per-instance with
               style="--items-base: 1; --items-md: 4;" if a usage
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
            --carousel-dot-color: rgb(var(--color-subtle));
            --carousel-dot-active-color: rgb(var(--color-primary));
            --carousel-center-padding: 0px;
            --carousel-fade: 2rem;
            --carousel-arrow-size: 2.75rem;

            /* Active items-per-view, set by media queries below. The
               width formula divides the available track width minus
               the inter-item gaps by the count. Resulting item width
               adjusts smoothly to the viewport. */
            --items-per-view: var(--items-base);

            display: block;
            position: relative;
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
            /* (track width - total gaps) / items-per-view. The
               (n - 1) gap count makes the math correct regardless
               of how many items the slot ends up with. */
            width: calc(
                (100% - var(--carousel-gap) * (var(--items-per-view) - 1))
                / var(--items-per-view)
            );
            flex-shrink: 0;
            scroll-snap-align: start;
            scroll-snap-stop: normal;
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

        [part="autoplay-toggle"] {
            position: absolute;
            top: 0.5rem;
            inset-inline-end: 0.5rem;
            z-index: 11;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 2rem;
            height: 2rem;
            padding: 0;
            border: none;
            border-radius: 9999px;
            background: var(--carousel-button-background);
            color: var(--carousel-button-color);
            cursor: pointer;
        }

        [part="autoplay-toggle"] svg {
            width: 1rem;
            height: 1rem;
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

        [part="dot"] {
            background: var(--carousel-dot-color);
            border: 0;
            border-radius: 9999px;
            cursor: pointer;
            height: 14px;
            padding: 0;
            width: 14px;
        }

        [part="dot"][aria-current="true"] {
            background: var(--carousel-dot-active-color);
        }
    `,L]);const _="hyperion-carousel";var m;const S=((m=window.hyperion)==null?void 0:m.define)??((s,a)=>(window.hyperionQueue=window.hyperionQueue||[]).push([s,a]));var p,y;(y=(p=window.hyperion)==null?void 0:p.isClaimed)!=null&&y.call(p,_)||S(_,f);
//# sourceMappingURL=hyperion-carousel.Cy8SFojs.js.map
