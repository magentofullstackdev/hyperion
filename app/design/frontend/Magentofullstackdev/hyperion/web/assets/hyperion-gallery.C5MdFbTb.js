const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./photoswipe.DSulWsr7.css"])))=>i.map(i=>d[i]);
var S=Object.defineProperty;var $=(e,t,i)=>t in e?S(e,t,{enumerable:!0,configurable:!0,writable:!0,value:i}):e[t]=i;var u=(e,t,i)=>$(e,typeof t!="symbol"?t+"":t,i);import{_ as d}from"./preload-helper.Dp1pzeXC.js";import{i as P,a as L,b as n}from"./lit-element.CGWggwb8.js";import{v as B}from"./video-embed.DKksYnnk.js";import{r as k}from"./motion-styles._IaYuIfJ.js";const _=2.5,z=40;let c=null,A=null;function w(e){return new Promise(t=>{const i=new Image;i.onload=()=>t(i.naturalWidth>0),i.onerror=()=>t(!1),i.src=e})}function I(){return c||(c=w("data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==")),c}function E(){return A||(A=w("data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAAAEQAABAAEAAAAAARYAAQAAABgAAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAMAAAAABNjb2xybmNseAACAAIABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACBtZGF0EgAKCBgABogQEDQgMgkQAAAAB8dSLfI=")),A}async function C(e){const t=e.full||e.img||"";return e.fullAvif&&await E()?e.fullAvif:e.fullWebp&&await I()?e.fullWebp:t}function W(){const e=document.documentElement;if(e.hasAttribute("data-hyperion-pswp-theme"))return;e.setAttribute("data-hyperion-pswp-theme","true");const t=document.createElement("style");t.setAttribute("data-hyperion","pswp-theme"),t.textContent=`
        .pswp {
            --pswp-bg: #ffffff;
            --pswp-icon-color: #1f2937;
            --pswp-icon-color-secondary: #ffffff;
            --pswp-icon-stroke-color: #ffffff;
            --pswp-icon-stroke-width: 2;
            --pswp-placeholder-bg: #f4f4f5;
            --pswp-error-text-color: #1f2937;
            --pswp-root-z-index: 100000;
        }
        .pswp__bg {
            background: #ffffff;
        }
        .pswp__counter,
        .pswp__error-msg {
            color: #1f2937;
            text-shadow: none;
        }
        .pswp__button {
            color: #1f2937;
        }
        .pswp__button:hover,
        .pswp__button:focus-visible {
            color: rgb(var(--color-primary, 37 99 235));
        }
    `,document.head.appendChild(t)}function T(e){if(!e||typeof e!="object")return null;const t=e.full||e.url||e.img||e.thumb||"",i=e.img||e.url||e.full||e.thumb||"",o=e.thumb||e.img||e.url||e.full||"";return i?{thumb:o,img:i,full:t,thumbWebp:(e.thumbWebp||"").toString(),imgWebp:(e.imgWebp||"").toString(),fullWebp:(e.fullWebp||"").toString(),thumbAvif:(e.thumbAvif||"").toString(),imgAvif:(e.imgAvif||"").toString(),fullAvif:(e.fullAvif||"").toString(),caption:(e.caption||e.label||"").toString(),isMain:!!e.isMain,position:Number.isFinite(+e.position)?+e.position:0,type:e.videoUrl&&String(e.type||"").includes("video")?"video":"image",videoUrl:(e.videoUrl||"").toString(),videoTitle:(e.videoTitle||e.caption||"").toString()}:null}function b(e){if(!e)return[];if(Array.isArray(e))return e.map(T).filter(Boolean);if(typeof e=="string"){const t=e.trim();if(!t)return[];try{const i=JSON.parse(t);return b(i)}catch{return[]}}return[]}class g extends P{constructor(){super(),this.images="",this.alt="",this.zoomScale=_,this.galleryLabel="Product image gallery",this.expandLabel="Open fullscreen",this.playLabel="Play video",this.closeLabel="Close",this.imageLabel="Image %1",this.videoLabel="Video %1",this._swipe=null,this._swiped=!1,this._base=[],this._current=[],this._activeIndex=0,this._zoomActive=!1,this._originX=50,this._originY=50,this._lightboxBusy=!1,this._lightboxPromise=null,this._onGalleryUpdate=this._onGalleryUpdate.bind(this)}connectedCallback(){super.connectedCallback(),document.addEventListener("hyperion:gallery-update",this._onGalleryUpdate)}disconnectedCallback(){super.disconnectedCallback(),document.removeEventListener("hyperion:gallery-update",this._onGalleryUpdate)}willUpdate(t){if(t.has("images")){const i=b(this.images);this._base=i,this._current=i,this._activeIndex=i.length?Math.min(this._activeIndex,i.length-1):0}}_onGalleryUpdate(t){const i=(t==null?void 0:t.detail)||{},o=b(i.images);if(this._videoPlaying=!1,o.length>0){this._current=o,this._activeIndex=0;return}this._current=this._base,this._activeIndex=0}_onThumbClick(t){var i;t<0||t>=this._current.length||(this._activeIndex=t,this._zoomActive=!1,this._videoPlaying=((i=this._current[t])==null?void 0:i.type)==="video")}_playVideo(t){var i;t==null||t.stopPropagation(),((i=this._activeImage())==null?void 0:i.type)==="video"&&(this._videoPlaying=!0)}_renderVideoStage(t){const i=this._videoPlaying?B(t.videoUrl,{autoplay:!0}):null;return i?n`
                <div part="video" data-provider="${i.includes("vimeo")?"vimeo":"youtube"}">
                    <iframe part="video-frame"
                            src="${i}"
                            title="${t.videoTitle||t.caption||this.alt||"Product video"}"
                            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                            allowfullscreen
                            loading="lazy"
                            referrerpolicy="strict-origin-when-cross-origin"></iframe>
                </div>`:n`
            <div part="video" data-poster>
                <img part="main-image" src="${t.img||""}" alt="${t.caption||this.alt||""}" loading="eager">
                <button type="button" part="play-button" aria-label="${this.playLabel}" @click=${this._playVideo}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
                </button>
            </div>`}_activeImage(){return this._current[this._activeIndex]||null}_positionLabel(t,i){const o=String(t||"");return o.includes("%1")?o.replace("%1",String(i)):`${o} ${i}`.trim()}_onSwipeStart(t){t.pointerType!=="mouse"&&(this._swipe={id:t.pointerId,x:t.clientX,y:t.clientY})}_onSwipeCancel(){this._swipe=null}_onSwipeEnd(t){const i=this._swipe;if(this._swipe=null,!i||i.id!==t.pointerId||this._current.length<2)return;const o=t.clientX-i.x,a=t.clientY-i.y;if(Math.abs(o)<z||Math.abs(o)<=Math.abs(a))return;this._swiped=!0;const r=this._current.length;this._onThumbClick((this._activeIndex+(o<0?1:r-1))%r)}_onPointerEnter(t){t.pointerType!=="touch"&&(this._zoomActive=!0,this._updateOrigin(t))}_updateOrigin(t){if(!this._zoomActive)return;const i=t.currentTarget.getBoundingClientRect(),o=(t.clientX-i.left)/i.width*100,a=(t.clientY-i.top)/i.height*100;this._originX=Math.max(0,Math.min(100,o)),this._originY=Math.max(0,Math.min(100,a))}_onPointerLeave(){this._zoomActive=!1}async _openLightbox(t){var o;if(t&&t.preventDefault(),this._swiped){this._swiped=!1;return}if(this._lightboxBusy)return;const i=this._current;if(i.length){this._lightboxBusy=!0;try{const{PhotoSwipeLightbox:a}=await this._loadPhotoSwipe(),r=(o=this.shadowRoot)==null?void 0:o.querySelector('[part="main-image"]'),p=r!=null&&r.naturalWidth&&(r!=null&&r.naturalHeight)?{w:r.naturalWidth,h:r.naturalHeight}:{w:1600,h:1600},m=await Promise.all(i.map(s=>C(s))),f=await Promise.all(m.map(s=>this._probeImage(s,p))),x=i.map((s,l)=>({src:m[l],alt:s.caption||this.alt||"",width:f[l].w,height:f[l].h})),h=new a({dataSource:x,pswpModule:()=>d(()=>import("./photoswipe.esm.D2Nf-uDI.js"),[],import.meta.url),showHideAnimationType:"fade",bgOpacity:.92,closeTitle:this.closeLabel,zoomTitle:"Zoom",arrowPrevTitle:"Previous image",arrowNextTitle:"Next image"});h.on("uiRegister",()=>{var s,l,y;(y=(l=(s=h.pswp)==null?void 0:s.ui)==null?void 0:l.registerElement)==null||y.call(l,{name:"download-button",ariaLabel:"Download image",order:8,isButton:!1,tagName:"div"})}),h.on("close",()=>{h.destroy()}),h.init(),h.loadAndOpen(this._activeIndex)}catch(a){console.error("hyperion-gallery: lightbox failed to load",a)}finally{this._lightboxBusy=!1}}}_probeImage(t,i){if(!t)return Promise.resolve(i);if(this._probeCache||(this._probeCache=new Map),this._probeCache.has(t))return this._probeCache.get(t);const o=new Promise(a=>{const r=new Image;r.onload=()=>a({w:r.naturalWidth,h:r.naturalHeight}),r.onerror=()=>a(i),r.src=t});return this._probeCache.set(t,o),o}_loadPhotoSwipe(){return this._lightboxPromise||(this._lightboxPromise=Promise.all([d(()=>import("./photoswipe-lightbox.esm.4VpeJUsy.js"),[],import.meta.url),d(()=>Promise.resolve({}),__vite__mapDeps([0]),import.meta.url)]).then(([t])=>(W(),{PhotoSwipeLightbox:t.default}))),this._lightboxPromise}_renderMainStage(t,i,o){return n`
            <div part="main"
                 @pointerenter=${this._onPointerEnter}
                 @pointermove=${this._updateOrigin}
                 @pointerleave=${this._onPointerLeave}
                 @pointerdown=${this._onSwipeStart}
                 @pointerup=${this._onSwipeEnd}
                 @pointercancel=${this._onSwipeCancel}
                 @click=${this._openLightbox}>
                <picture>
                    ${t!=null&&t.imgAvif?n`<source type="image/avif" srcset="${t.imgAvif}">`:""}
                    ${t!=null&&t.imgWebp?n`<source type="image/webp" srcset="${t.imgWebp}">`:""}
                    <img part="main-image"
                         src="${(t==null?void 0:t.img)||""}"
                         alt="${(t==null?void 0:t.caption)||this.alt||""}"
                         loading="eager"
                         fetchpriority="high"
                         itemprop="image">
                </picture>
                <div part="zoom-overlay"
                     data-active="${String(this._zoomActive)}"
                     style="background-image:${o};
                            background-size: calc(${i} * 100%);
                            background-position: ${this._originX}% ${this._originY}%;"
                     aria-hidden="true"></div>
                <button type="button"
                        part="expand-button"
                        aria-label="${this.expandLabel}"
                        @click=${this._openLightbox}
                        @pointerenter=${a=>a.stopPropagation()}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <polyline points="15 3 21 3 21 9"></polyline>
                        <polyline points="9 21 3 21 3 15"></polyline>
                        <line x1="21" y1="3" x2="14" y2="10"></line>
                        <line x1="3" y1="21" x2="10" y2="14"></line>
                    </svg>
                </button>
            </div>
        `}render(){if(!this._current.length)return n`<slot></slot>`;const t=this._activeImage(),i=this.zoomScale||_,o=t?`url(${t.full||t.img})`:"none",a=(t==null?void 0:t.type)==="video";return n`
            ${a?this._renderVideoStage(t):this._renderMainStage(t,i,o)}
            ${this._current.length>1?n`
                    <div part="thumbs"
                         role="group"
                         aria-label="${this.galleryLabel}">
                        ${this._current.map((r,p)=>n`
                            <button type="button"
                                    part="thumb"
                                    data-type="${r.type}"
                                    aria-current="${p===this._activeIndex?"true":"false"}"
                                    aria-label="${r.type==="video"?r.videoTitle||this._positionLabel(this.videoLabel,p+1):r.caption||this._positionLabel(this.imageLabel,p+1)}"
                                    @click=${()=>this._onThumbClick(p)}>
                                ${r.type==="video"?n`<span part="thumb-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>`:""}
                                <picture>
                                    ${r.thumbAvif?n`<source type="image/avif" srcset="${r.thumbAvif}">`:""}
                                    ${r.thumbWebp?n`<source type="image/webp" srcset="${r.thumbWebp}">`:""}
                                    <img src="${r.thumb||r.img}"
                                         alt=""
                                         loading="lazy"
                                         decoding="async">
                                </picture>
                            </button>
                        `)}
                    </div>
                `:""}
        `}}u(g,"properties",{images:{type:String},alt:{type:String},zoomScale:{type:Number,attribute:"zoom-scale",reflect:!0},galleryLabel:{type:String,attribute:"gallery-label"},expandLabel:{type:String,attribute:"expand-label"},playLabel:{type:String,attribute:"play-label"},closeLabel:{type:String,attribute:"close-label"},imageLabel:{type:String,attribute:"image-label"},videoLabel:{type:String,attribute:"video-label"},_base:{state:!0},_current:{state:!0},_activeIndex:{state:!0},_zoomActive:{state:!0},_originX:{state:!0},_originY:{state:!0},_lightboxBusy:{state:!0},_videoPlaying:{state:!0}}),u(g,"styles",[L`
        :host {
            --hg-radius: 1rem;
            --hg-thumb-size: 5rem;
            --hg-zoom-scale: 2.5;
            --hg-border: rgb(var(--color-subtle));
            --hg-border-active: rgb(var(--color-primary));
            --hg-surface-raised: rgb(var(--color-surface-raised));
            display: block;
        }

        [part="main"] {
            position: relative;
            aspect-ratio: 1 / 1;
            background: var(--hg-surface-raised);
            border-radius: var(--hg-radius);
            overflow: hidden;
            cursor: zoom-in;
            /* Horizontal drags are the swipe, vertical ones the page scroll. */
            touch-action: pan-y;
        }

        [part="main-image"] {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: contain;
            transition: transform var(--hyperion-motion-fast) var(--hyperion-ease-out);
            user-select: none;
        }

        [part="zoom-overlay"] {
            position: absolute;
            inset: 0;
            background-repeat: no-repeat;
            pointer-events: none;
            opacity: 0;
            transition: opacity var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }

        [part="zoom-overlay"][data-active="true"] {
            opacity: 1;
        }

        /* Only show hover-zoom on fine-pointer devices. Touch users get
           the lightbox instead (cleaner finger-friendly interaction). */
        @media (any-pointer: coarse) {
            [part="zoom-overlay"] {
                display: none !important;
            }
            [part="main"] {
                cursor: default;
            }
        }

        [part="expand-button"] {
            position: absolute;
            bottom: 0.75rem;
            inset-inline-end: 0.75rem;
            width: 2.25rem;
            height: 2.25rem;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 0;
            background: rgb(var(--color-surface) / 0.9);
            color: rgb(var(--color-secondary));
            border: 1px solid var(--hg-border);
            border-radius: 9999px;
            cursor: pointer;
            box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);
            transition: background-color var(--hyperion-motion-fast) var(--hyperion-ease-standard), color var(--hyperion-motion-fast) var(--hyperion-ease-standard), transform var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }

        [part="expand-button"]:hover,
        [part="expand-button"]:focus-visible {
            background: rgb(var(--color-surface));
            color: rgb(var(--color-primary));
            outline: none;
            transform: scale(1.05);
        }

        [part="expand-button"] svg {
            width: 1rem;
            height: 1rem;
            stroke: currentColor;
            fill: none;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
        }

        [part="thumbs"] {
            display: flex;
            gap: 0.75rem;
            overflow-x: auto;
            padding: 0.5rem 0;
            scroll-behavior: smooth;
        }

        [part="video"] {
            position: relative;
            width: 100%;
            aspect-ratio: 16 / 9;
            overflow: hidden;
            border-radius: 0.75rem;
            background: #000;
        }
        [part="video-frame"] {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            border: 0;
        }
        [part="video"][data-poster] img {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }
        [part="play-button"],
        [part="thumb-play"] {
            position: absolute;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 9999px;
            background: rgb(0 0 0 / 0.6);
            color: #fff;
            border: 0;
        }
        [part="play-button"] {
            top: 50%;
            left: 50%;
            width: 4rem;
            height: 4rem;
            transform: translate(-50%, -50%);
            cursor: pointer;
        }
        [part="play-button"]:focus-visible {
            outline: 2px solid #fff;
            outline-offset: 2px;
        }
        [part="play-button"] svg,
        [part="thumb-play"] svg {
            width: 55%;
            height: 55%;
            fill: currentColor;
        }
        [part="thumb-play"] {
            top: 50%;
            left: 50%;
            width: 1.75rem;
            height: 1.75rem;
            transform: translate(-50%, -50%);
            pointer-events: none;
            z-index: 1;
        }
        [part="thumb"] {
            flex: 0 0 var(--hg-thumb-size);
            width: var(--hg-thumb-size);
            height: var(--hg-thumb-size);
            padding: 0;
            background: var(--hg-surface-raised);
            border: 2px solid transparent;
            border-radius: 0.5rem;
            overflow: hidden;
            cursor: pointer;
            transition: border-color var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }

        [part="thumb"]:hover,
        [part="thumb"]:focus-visible {
            border-color: rgba(var(--color-primary), 0.4);
            outline: none;
        }

        [part="thumb"][aria-current="true"] {
            border-color: var(--hg-border-active);
        }

        [part="thumb"] img {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: cover;
        }
    `,k]);var v;const M=((v=window.hyperion)==null?void 0:v.define)??((e,t)=>(window.hyperionQueue=window.hyperionQueue||[]).push([e,t]));M("hyperion-gallery",g);
//# sourceMappingURL=hyperion-gallery.C5MdFbTb.js.map
