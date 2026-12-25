const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./photoswipe.DSulWsr7.css"])))=>i.map(i=>d[i]);
var O=Object.defineProperty;var G=(r,t,e)=>t in r?O(r,t,{enumerable:!0,configurable:!0,writable:!0,value:e}):r[t]=e;var _=(r,t,e)=>G(r,typeof t!="symbol"?t+"":t,e);import{a as U,i as D,_ as y,b as n,A as d}from"./entry.B6OuxgVn.js";import{v as Z}from"./video-embed.DKksYnnk.js";import{r as j,a as I,c as K,p as N}from"./header.wVhNo-md.js";const z=2.5,T="Image %1",q="(min-width: 1024px) calc(min(100vw, 80rem) / 2 - 3.5rem), calc(100vw - 2rem)",V=800,Q=320,Y="(hover: hover) and (pointer: fine)",A="hyperionLightbox";function P(r){return[r.type,r.img,r.full,r.videoUrl,r.sources.map(t=>t.url).join(" ")].join("|")}function v(r,t){return r===t?!0:r.length===t.length&&r.every((e,i)=>P(e)===P(t[i]))}let B=null,E=null;function H(r){return new Promise(t=>{const e=new Image;e.onload=()=>t(e.naturalWidth>0),e.onerror=()=>t(!1),e.src=r})}function X(){return B??(B=H("data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==")),B}function J(){return E??(E=H("data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAAAEQAABAAEAAAAAARYAAQAAABgAAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAMAAAAABNjb2xybmNseAACAAIABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACBtZGF0EgAKCBgABogQEDQgMgkQAAAAB8dSLfI=")),E}async function R(r){const t=r.full||r.img||"";return r.fullAvif&&await J()?r.fullAvif:r.fullWebp&&await X()?r.fullWebp:t}const b=r=>Number.isInteger(+r)&&+r>0?+r:null;function tt(r){return Array.isArray(r)?r.map(t=>({w:b(t==null?void 0:t.w),url:String((t==null?void 0:t.url)||""),webp:String((t==null?void 0:t.webp)||""),avif:String((t==null?void 0:t.avif)||"")})).filter(t=>t.w!==null&&t.url!=="").sort((t,e)=>t.w-e.w):[]}function et(r){if(!r||typeof r!="object")return null;const t=r.full||r.url||r.img||r.thumb||"",e=r.img||r.url||r.full||r.thumb||"",i=r.thumb||r.img||r.url||r.full||"";if(!e)return null;const o=b(r.fullW),s=b(r.fullH);return{thumb:i,img:e,full:t,thumbWebp:String(r.thumbWebp||""),imgWebp:String(r.imgWebp||""),fullWebp:String(r.fullWebp||""),thumbAvif:String(r.thumbAvif||""),imgAvif:String(r.imgAvif||""),fullAvif:String(r.fullAvif||""),sources:tt(r.sources),fullW:o&&s?o:null,fullH:o&&s?s:null,caption:String(r.caption||r.label||""),isMain:!!r.isMain,position:Number.isFinite(+r.position)?+r.position:0,type:r.videoUrl&&String(r.type||"").includes("video")?"video":"image",videoUrl:String(r.videoUrl||""),videoTitle:String(r.videoTitle||"")}}function w(r){if(!r)return[];if(Array.isArray(r))return r.map(et).filter(Boolean);if(typeof r=="string"){const t=r.trim();if(!t)return[];try{return w(JSON.parse(t))}catch{return[]}}return[]}function x(r,t){return r.filter(i=>i[t]).map(i=>`${i[t]} ${i.w}w`).join(", ")}function it(r){return`url("${String(r).replace(/["\\\n\r]/g,t=>encodeURIComponent(t))}")`}function rt(r){const t=/^\s*(\d*\.?\d+)(ms|s)\s*$/.exec(String(r||""));return t?Math.round(parseFloat(t[1])*(t[2]==="s"?1e3:1)):null}function ot(){if(N())return 0;const r=typeof getComputedStyle=="function"?getComputedStyle(document.documentElement).getPropertyValue("--hyperion-motion-slow"):"";return rt(r)??Q}const st=r=>typeof requestAnimationFrame=="function"?requestAnimationFrame(r):setTimeout(r,16),at=r=>typeof cancelAnimationFrame=="function"?cancelAnimationFrame(r):clearTimeout(r);let W=0;class S extends U{constructor(){super(),this.images="",this.alt="",this.productId="",this.zoomScale=z,this.galleryLabel="Product image gallery",this.roledescriptionLabel="",this.expandLabel="Open fullscreen",this.playLabel="Play video",this.closeLabel="Close",this.zoomLabel="Zoom",this.previousLabel="Previous image",this.nextLabel="Next image",this.imageLabel=T,this.videoLabel="Video %1",this.positionLabel="",this._base=[],this._current=this._base,this._activeIndex=0,this._armed=new Set,this._zoomActive=!1,this._lightboxBusy=!1,this._videoPlaying=!1,this._lightboxPromise=null,this._lightboxGeneration=0,this._lightboxOpener=null,this._probeCache=new Map,this._mainSlotted=null,this._sizes=q,this._scrollTarget=null,this._resetScroll=!1,this._observer=null,this._zoomRect=null,this._zoomPoint=null,this._zoomFrame=0,this._lightbox=null,this._historyToken=null,this._closingFromHistory=!1,this._awaitingBack=!1,this._onGalleryUpdate=this._onGalleryUpdate.bind(this),this._onIntersect=this._onIntersect.bind(this),this._onPopState=this._onPopState.bind(this),this._onWindowScroll=()=>{this._zoomRect=null}}connectedCallback(){super.connectedCallback(),this._adoptMainImage(),document.addEventListener("hyperion:gallery-update",this._onGalleryUpdate),document.dispatchEvent(new CustomEvent("hyperion:gallery-request",{detail:{productId:this.productId?Number(this.productId):null}}))}disconnectedCallback(){var t;super.disconnectedCallback(),document.removeEventListener("hyperion:gallery-update",this._onGalleryUpdate),window.removeEventListener("scroll",this._onWindowScroll),(t=this._observer)==null||t.disconnect(),this._observer=null,this._zoomFrame&&at(this._zoomFrame),this._zoomFrame=0,this._lightboxGeneration+=1,this._closeLightbox()}_adoptMainImage(){const t=this.querySelector("[data-hyperion-gallery-main]");if(!t){this._mainSlotted=null;return}const e=t.parentElement,i=e&&e!==this&&e.tagName==="PICTURE"&&e.parentElement===this?e:t;if(i.parentElement!==this){this._mainSlotted=null;return}i.getAttribute("slot")!=="main"&&i.setAttribute("slot","main"),this._mainSlotted=i;const o=b(t.getAttribute("width")),s=b(t.getAttribute("height"));o&&s&&this.style.setProperty("--hg-ratio",`${o} / ${s}`);const a=(t.getAttribute("sizes")||"").trim();a&&(this._sizes=a)}willUpdate(t){if(!this.hasUpdated&&this._mainSlotted===null&&this._adoptMainImage(),t.has("images")){const e=w(this.images),i=!this.hasUpdated&&this._current!==this._base&&!v(this._current,e);this._base=e,i||(this._current=e);const o=this._current.length;this._activeIndex=o?Math.min(this._activeIndex,o-1):0}if((t.has("_current")||t.has("images"))&&(this._armed=new Set),this._armAround(this._activeIndex),t.has("zoomScale")){const e=Number(this.zoomScale)>0?Number(this.zoomScale):z;this.style.setProperty("--hg-zoom-scale",String(e))}}updated(t){t.has("_current")&&this._observeSlides(),this._resetScroll&&(this._resetScroll=!1,this._scrollTarget=0,this._scrollToSlide(0,"auto")),t.has("_activeIndex")&&t.get("_activeIndex")!==void 0&&this._revealThumb(this._activeIndex)}_onGalleryUpdate(t){const e=(t==null?void 0:t.detail)||{};if(this.productId&&String(e.productId??"")!==String(this.productId))return;const i=w(e.images),o=!i.length||v(i,this._base)?this._base:i;v(o,this._current)||(this._lightboxGeneration+=1,this._closeLightbox(),this._videoPlaying=!1,this._zoomActive=!1,this._setZoomBackground(""),this._current=o,this._activeIndex=0,this._scrollTarget=null,this._resetScroll=this.hasUpdated)}_activeImage(){return this._current[this._activeIndex]||null}_armAround(t){const e=this._current.length;for(const i of[t-1,t,t+1])i>=0&&i<e&&this._armed.add(i)}_select(t,{fromScroll:e=!1,play:i=!1}={}){var l;const o=this._current.length;if(!o)return;const s=Math.max(0,Math.min(o-1,t)),a=s!==this._activeIndex;this._activeIndex=s,this._videoPlaying=i&&((l=this._current[s])==null?void 0:l.type)==="video",a&&this._refreshZoom(),e||(this._scrollTarget=s,this._scrollToSlide(s,I()))}_slide(t){var e,i;return((i=(e=this.renderRoot)==null?void 0:e.querySelector)==null?void 0:i.call(e,`[part="slide"][data-index="${t}"]`))??null}_scrollToSlide(t,e){const i=this._slide(t);if(typeof(i==null?void 0:i.scrollIntoView)!="function"){this._scrollTarget===t&&(this._scrollTarget=null);return}i.scrollIntoView({inline:"start",block:"nearest",behavior:e,container:"nearest"})}_revealThumb(t){var a,l;const e=(l=(a=this.renderRoot)==null?void 0:a.querySelector)==null?void 0:l.call(a,'[part="thumbs"]'),i=e==null?void 0:e.querySelectorAll('[part="thumb"]')[t];if(!e||typeof(i==null?void 0:i.scrollIntoView)!="function"||e.scrollWidth<=e.clientWidth)return;const o=e.getBoundingClientRect(),s=i.getBoundingClientRect();s.left>=o.left&&s.right<=o.right||s.top<0||s.bottom>(window.innerHeight||document.documentElement.clientHeight)||i.scrollIntoView({inline:"nearest",block:"nearest",behavior:I(),container:"nearest"})}_observeSlides(){var e,i,o;(e=this._observer)==null||e.disconnect(),this._observer=null;const t=(o=(i=this.renderRoot)==null?void 0:i.querySelector)==null?void 0:o.call(i,'[part="track"]');!t||typeof IntersectionObserver!="function"||this._current.length<2||(this._observer=new IntersectionObserver(this._onIntersect,{root:t,threshold:.6}),t.querySelectorAll('[part="slide"]').forEach(s=>this._observer.observe(s)))}_onIntersect(t){for(const e of t){if(!e.isIntersecting||e.intersectionRatio<.6)continue;const i=Number(e.target.getAttribute("data-index"));if(Number.isInteger(i)){if(this._scrollTarget!==null){i===this._scrollTarget&&(this._scrollTarget=null);continue}i!==this._activeIndex&&this._select(i,{fromScroll:!0})}}}_onTrackGesture(){this._scrollTarget=null}_isRtl(){return typeof getComputedStyle=="function"&&getComputedStyle(this).direction==="rtl"}_keyTarget(t){const e=this._current.length-1,i=this._isRtl()?"ArrowLeft":"ArrowRight",o=this._isRtl()?"ArrowRight":"ArrowLeft";switch(t.key){case i:return Math.min(e,this._activeIndex+1);case o:return Math.max(0,this._activeIndex-1);case"Home":return 0;case"End":return e;default:return null}}_onTrackKeydown(t){if(t.defaultPrevented||t.altKey||t.ctrlKey||t.metaKey)return;const e=this._keyTarget(t);e!==null&&(t.preventDefault(),this._select(e))}_onThumbsKeydown(t){if(t.altKey||t.ctrlKey||t.metaKey)return;const e=this._keyTarget(t);e!==null&&(t.preventDefault(),t.stopPropagation(),this._select(e),this.updateComplete.then(()=>{var i;(i=this.renderRoot.querySelectorAll('[part="thumb"]')[e])==null||i.focus({preventScroll:!0})}))}_onThumbClick(t){this._select(t,{play:!0})}_playVideo(t){var e;t==null||t.stopPropagation(),((e=this._activeImage())==null?void 0:e.type)==="video"&&(this._videoPlaying=!0)}_positionText(t){const e=this._current.length;return this.positionLabel?this.positionLabel.replace("%1",String(t+1)).replace("%2",String(e)):this.imageLabel&&this.imageLabel!==T?this._positionLabel(this.imageLabel,`${t+1} / ${e}`):`Image ${t+1} of ${e}`}_positionLabel(t,e){const i=String(t||"");return i.includes("%1")?i.replace("%1",String(e)):`${i} ${e}`.trim()}_overlay(){var t,e;return((e=(t=this.renderRoot)==null?void 0:t.querySelector)==null?void 0:e.call(t,'[part="zoom-overlay"]'))??null}_canZoom(t){var e;return(t==null?void 0:t.pointerType)==="touch"||typeof matchMedia=="function"&&!matchMedia(Y).matches?!1:((e=this._activeImage())==null?void 0:e.type)==="image"}_onPointerEnter(t){this._canZoom(t)&&(this._zoomRect=t.currentTarget.getBoundingClientRect(),window.addEventListener("scroll",this._onWindowScroll,{passive:!0}),this._zoomActive=!0,this._queueOrigin(t),this._loadZoomBackground(),this._warmLightbox())}_onPointerMove(t){this._zoomActive&&(this._zoomRect||(this._zoomRect=t.currentTarget.getBoundingClientRect()),this._queueOrigin(t))}_onPointerLeave(){window.removeEventListener("scroll",this._onWindowScroll),this._zoomRect=null,this._zoomActive&&(this._zoomActive=!1)}_queueOrigin(t){this._zoomPoint={x:t.clientX,y:t.clientY},!this._zoomFrame&&(this._zoomFrame=st(()=>{this._zoomFrame=0;const e=this._zoomRect,i=this._overlay(),o=this._zoomPoint;if(!e||!i||!o||!e.width||!e.height)return;const s=Math.max(0,Math.min(100,(o.x-e.left)/e.width*100)),a=Math.max(0,Math.min(100,(o.y-e.top)/e.height*100));i.style.setProperty("--origin-x",`${s}%`),i.style.setProperty("--origin-y",`${a}%`)}))}async _loadZoomBackground(){const t=this._activeImage();if(!t||t.type!=="image")return;const e=await R(t);this._zoomActive&&this._activeImage()===t&&this._setZoomBackground(e)}_setZoomBackground(t){const e=this._overlay();e&&(t?e.style.setProperty("background-image",it(t)):e.style.removeProperty("background-image"))}_refreshZoom(){this._setZoomBackground(""),this._zoomActive&&this._loadZoomBackground()}_warmLightbox(){this._loadPhotoSwipe().catch(()=>{})}async _openLightbox(t){if(t==null||t.preventDefault(),this._lightboxBusy||this._lightbox)return;const e=this._current;if(!e.length)return;const i=this._activeIndex;this._armAround(i),this._lightboxOpener=this.renderRoot.activeElement??null;const o=this._lightboxGeneration;this._lightboxBusy=!0;try{const[{PhotoSwipeLightbox:s,PhotoSwipe:a},l]=await Promise.all([this._loadPhotoSwipe(),Promise.all(e.map(u=>R(u)))]);if(o!==this._lightboxGeneration)return;let c=e[i].fullW?{w:e[i].fullW,h:e[i].fullH}:null;if(c||(c=await this._probeImage(l[i])),o!==this._lightboxGeneration)return;const p=e.find(u=>u.fullW),k=c||(p?{w:p.fullW,h:p.fullH}:null)||this._stageSize(),L=e.map((u,g)=>{const f=g===i?c:u.fullW?{w:u.fullW,h:u.fullH}:null;return{src:l[g],alt:u.caption||this.alt||"",width:(f||k).w,height:(f||k).h,hyperionSized:!!f}}),$=ot(),h=new s({dataSource:L,pswpModule:a,showHideAnimationType:"fade",showAnimationDuration:$,hideAnimationDuration:$,preload:[1,1],bgOpacity:.92,closeTitle:this.closeLabel,zoomTitle:this.zoomLabel,arrowPrevTitle:this.previousLabel,arrowNextTitle:this.nextLabel,returnFocus:!1});h.on("loadComplete",({content:u,slide:g})=>this._fitLoadedSlide(L,u,g)),h.on("beforeOpen",()=>this._pushLightboxState()),h.on("afterInit",()=>this._describeLightbox(h.pswp)),h.on("change",()=>this._sayLightboxPosition(h.pswp)),h.on("close",()=>this._onLightboxClose()),h.on("destroy",()=>{this._lightbox===h&&(this._lightbox=null,this._lightboxStatus=null),this._returnFocus()}),h.init(),this._lightbox=h,h.loadAndOpen(i)||(this._lightbox=null,h.destroy())}catch(s){console.error("hyperion-gallery: lightbox failed to load",s)}finally{this._lightboxBusy=!1}}_describeLightbox(t){var o,s,a,l;const e=t==null?void 0:t.element;if(!e)return;e.setAttribute("aria-modal","true"),e.addEventListener("keydown",c=>this._keepTabInLightbox(c,e)),this.galleryLabel&&e.setAttribute("aria-label",this.galleryLabel),this.roledescriptionLabel?(o=t.scrollWrap)==null||o.setAttribute("aria-roledescription",this.roledescriptionLabel):(s=t.scrollWrap)==null||s.removeAttribute("aria-roledescription");for(const c of((a=t.mainScroll)==null?void 0:a.itemHolders)??[])(l=c.el)==null||l.removeAttribute("aria-roledescription");const i=document.createElement("span");i.setAttribute("role","status"),Object.assign(i.style,{position:"absolute",width:"1px",height:"1px",margin:"-1px",padding:"0",overflow:"hidden",clipPath:"inset(50%)",whiteSpace:"nowrap",border:"0"}),e.append(i),this._lightboxStatus=i,this._lightboxSaid=t.currIndex}_sayLightboxPosition(t){const e=this._lightboxStatus,i=t==null?void 0:t.currIndex;!e||!Number.isInteger(i)||i===this._lightboxSaid||(this._lightboxSaid=i,e.textContent=this._positionText(i))}_keepTabInLightbox(t,e){if(t.key!=="Tab")return;const i=K(e).filter(a=>{var l;return((l=a.checkVisibility)==null?void 0:l.call(a,{visibilityProperty:!0}))??!0}),o=i.indexOf(document.activeElement);(t.shiftKey?o<=0:o===i.length-1)&&(t.preventDefault(),(i[t.shiftKey?i.length-1:0]??e).focus({preventScroll:!0}))}_returnFocus(){const t=this._lightboxOpener;if(this._lightboxOpener=null,!this.isConnected)return;const e=t!=null&&t.isConnected&&this.renderRoot.contains(t)?t:this.renderRoot.querySelector('[part="expand-button"]')??this.renderRoot.querySelector('[part="track"][tabindex]');e==null||e.focus({preventScroll:!0})}_closeLightbox(){const t=this._lightbox;if(t){if(t.pswp){t.pswp.close();return}this._lightbox=null,t.destroy()}}_fitLoadedSlide(t,e,i){var a;const o=t[e==null?void 0:e.index],s=e==null?void 0:e.element;!o||o.hyperionSized||!(s!=null&&s.naturalWidth)||!(s!=null&&s.naturalHeight)||(o.width=s.naturalWidth,o.height=s.naturalHeight,o.hyperionSized=!0,e.width=o.width,e.height=o.height,i&&(i.width=o.width,i.height=o.height,(a=i.resize)==null||a.call(i)))}_stageSize(){var i,o,s,a;const t=(a=(s=(o=(i=this.renderRoot)==null?void 0:i.querySelector)==null?void 0:o.call(i,'[part="main"]'))==null?void 0:s.getBoundingClientRect)==null?void 0:a.call(s),e=window.devicePixelRatio||1;return t!=null&&t.width&&(t!=null&&t.height)?{w:Math.round(t.width*e),h:Math.round(t.height*e)}:{w:1200,h:1500}}_pushLightboxState(){typeof(history==null?void 0:history.pushState)=="function"&&(W+=1,this._historyToken=`${Date.now()}-${W}`,this._closingFromHistory=!1,this._awaitingBack=!1,history.pushState({[A]:this._historyToken},""),window.addEventListener("popstate",this._onPopState,{capture:!0}))}_onPopState(t){var e,i;if(this._awaitingBack){this._awaitingBack=!1,t.stopImmediatePropagation(),this._releaseHistory();return}(e=this._lightbox)!=null&&e.pswp&&((i=t.state)==null?void 0:i[A])!==this._historyToken&&(t.stopImmediatePropagation(),this._closingFromHistory=!0,this._lightbox.pswp.close())}_onLightboxClose(){var e;if(this._historyToken===null)return;const t=((e=history.state)==null?void 0:e[A])===this._historyToken;if(!this._closingFromHistory&&t){this._awaitingBack=!0,history.back();return}this._releaseHistory()}_releaseHistory(){window.removeEventListener("popstate",this._onPopState,{capture:!0}),this._historyToken=null,this._closingFromHistory=!1}_probeImage(t){if(!t)return Promise.resolve(null);if(this._probeCache.has(t))return this._probeCache.get(t);const e=new Promise(i=>{const o=new Image;o.onload=()=>i(o.naturalWidth&&o.naturalHeight?{w:o.naturalWidth,h:o.naturalHeight}:null),o.onerror=()=>i(null),o.src=t});return this._probeCache.set(t,e),e}_loadPhotoSwipe(){return this._lightboxPromise||(this._lightboxPromise=Promise.all([y(()=>import("./photoswipe-lightbox.esm.4VpeJUsy.js"),[],import.meta.url),y(()=>import("./photoswipe.esm.D2Nf-uDI.js"),[],import.meta.url),y(()=>Promise.resolve({}),__vite__mapDeps([0]),import.meta.url)]).then(([t,e])=>({PhotoSwipeLightbox:t.default,PhotoSwipe:e.default}),t=>{throw this._lightboxPromise=null,t})),this._lightboxPromise}_usesMainSlot(t){return t===0&&this._mainSlotted!==null&&this._current===this._base}_renderPicture(t,e){const i=t.sources,o=e===0,s=t.caption||this.alt||"";if(!this._armed.has(e))return n`
                <picture>
                    <img part="main-image" alt="${s}" data-deferred loading="lazy" decoding="async">
                </picture>`;if(!i.length)return n`
                <picture>
                    ${t.imgAvif?n`<source type="image/avif" srcset="${t.imgAvif}">`:""}
                    ${t.imgWebp?n`<source type="image/webp" srcset="${t.imgWebp}">`:""}
                    <img part="main-image" src="${t.img}" alt="${s}"
                         loading="${o?"eager":"lazy"}" decoding="async">
                </picture>`;const a=x(i,"avif"),l=x(i,"webp"),c=(i.find(p=>p.w>=V)||i[i.length-1]).url;return n`
            <picture>
                ${a?n`<source type="image/avif" srcset="${a}" sizes="${this._sizes}">`:""}
                ${l?n`<source type="image/webp" srcset="${l}" sizes="${this._sizes}">`:""}
                <img part="main-image" src="${c}" srcset="${x(i,"url")}" sizes="${this._sizes}"
                     alt="${s}" loading="${o?"eager":"lazy"}" decoding="async">
            </picture>`}_renderVideo(t,e){const i=e===this._activeIndex,o=i&&this._videoPlaying?Z(t.videoUrl,{autoplay:!0}):null;return o?n`
                <div part="video" data-player data-provider="${o.includes("vimeo")?"vimeo":"youtube"}">
                    <iframe part="video-frame"
                            src="${o}"
                            title="${t.videoTitle||t.caption||this.alt||this._positionLabel(this.videoLabel,e+1)}"
                            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                            allowfullscreen
                            loading="lazy"
                            referrerpolicy="strict-origin-when-cross-origin"></iframe>
                </div>`:n`
            <div part="video" data-poster>
                <img part="main-image" src="${this._armed.has(e)&&t.img?t.img:d}"
                     data-deferred="${this._armed.has(e)?d:""}"
                     alt="${t.caption||this.alt||""}"
                     loading="${e===0?"eager":"lazy"}" decoding="async">
                <button type="button" part="play-button" aria-label="${this.playLabel}"
                        tabindex="${i?"0":"-1"}" @click=${this._playVideo}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
                </button>
            </div>`}_renderSlide(t,e,i){let o;return t.type==="video"?o=this._renderVideo(t,e):this._usesMainSlot(e)?o=n`<slot name="main"></slot>`:o=this._renderPicture(t,e),n`
            <div part="slide"
                 id="hg-slide-${e}"
                 data-index="${e}"
                 data-type="${t.type}"
                 role="${i?"tabpanel":d}"
                 aria-labelledby="${i?`hg-tab-${e}`:d}"
                 @click=${t.type==="image"?this._openLightbox:null}>
                ${o}
            </div>`}_renderThumb(t,e){const i=e===this._activeIndex,o=t.type==="video"?t.videoTitle||this._positionLabel(this.videoLabel,e+1):t.caption||this._positionLabel(this.imageLabel,e+1);return n`
            <button type="button"
                    part="thumb"
                    id="hg-tab-${e}"
                    role="tab"
                    data-type="${t.type}"
                    aria-selected="${i?"true":"false"}"
                    aria-controls="hg-slide-${e}"
                    aria-label="${o}"
                    tabindex="${i?"0":"-1"}"
                    @click=${()=>this._onThumbClick(e)}>
                ${t.type==="video"?n`<span part="thumb-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>`:""}
                <picture>
                    ${t.thumbAvif?n`<source type="image/avif" srcset="${t.thumbAvif}">`:""}
                    ${t.thumbWebp?n`<source type="image/webp" srcset="${t.thumbWebp}">`:""}
                    <img src="${t.thumb||t.img}" alt="" loading="lazy" decoding="async">
                </picture>
            </button>`}render(){if(!this._current.length)return n`<slot name="main"></slot><slot></slot>`;const t=this._current.length>1,e=this._activeImage(),i=(e==null?void 0:e.type)==="image";return n`
            <div part="main"
                 @pointerenter=${this._onPointerEnter}
                 @pointermove=${this._onPointerMove}
                 @pointerleave=${this._onPointerLeave}>
                <div part="track"
                     role="group"
                     aria-roledescription="${t&&this.roledescriptionLabel?this.roledescriptionLabel:d}"
                     aria-label="${this.galleryLabel}"
                     tabindex="${t?"0":d}"
                     @keydown=${t?this._onTrackKeydown:null}
                     @pointerdown=${this._onTrackGesture}
                     @wheel=${this._onTrackGesture}
                     @touchstart=${this._onTrackGesture}>
                    ${this._current.map((o,s)=>this._renderSlide(o,s,t))}
                </div>
                <div part="zoom-overlay"
                     data-active="${String(this._zoomActive&&i)}"
                     aria-hidden="true"></div>
                ${i?n`
                    <button type="button"
                            part="expand-button"
                            aria-label="${this.expandLabel}"
                            aria-busy="${this._lightboxBusy?"true":"false"}"
                            @focus=${this._warmLightbox}
                            @click=${this._openLightbox}>
                        ${this._lightboxBusy?n`<span part="spinner" aria-hidden="true"></span>`:n`<svg viewBox="0 0 24 24" aria-hidden="true">
                                <polyline points="15 3 21 3 21 9"></polyline>
                                <polyline points="9 21 3 21 3 15"></polyline>
                                <line x1="21" y1="3" x2="14" y2="10"></line>
                                <line x1="3" y1="21" x2="10" y2="14"></line>
                            </svg>`}
                    </button>`:""}
                ${t?n`<span part="status" role="status">${this._positionText(this._activeIndex)}</span>`:""}
            </div>
            ${t?n`
                <div part="thumbs"
                     role="tablist"
                     aria-label="${this.galleryLabel}"
                     @keydown=${this._onThumbsKeydown}>
                    ${this._current.map((o,s)=>this._renderThumb(o,s))}
                </div>`:""}
        `}}_(S,"properties",{images:{type:String},alt:{type:String},productId:{type:String,attribute:"product-id"},zoomScale:{type:Number,attribute:"zoom-scale",reflect:!0},galleryLabel:{type:String,attribute:"gallery-label"},roledescriptionLabel:{type:String,attribute:"roledescription-label"},expandLabel:{type:String,attribute:"expand-label"},playLabel:{type:String,attribute:"play-label"},closeLabel:{type:String,attribute:"close-label"},zoomLabel:{type:String,attribute:"zoom-label"},previousLabel:{type:String,attribute:"previous-label"},nextLabel:{type:String,attribute:"next-label"},imageLabel:{type:String,attribute:"image-label"},videoLabel:{type:String,attribute:"video-label"},positionLabel:{type:String,attribute:"position-label"},_base:{state:!0},_current:{state:!0},_activeIndex:{state:!0},_zoomActive:{state:!0},_lightboxBusy:{state:!0},_videoPlaying:{state:!0}}),_(S,"styles",[D`
        :host {
            --hg-radius: 1rem;
            --hg-thumb-size: 5rem;
            --hg-zoom-scale: 2.5;
            --hg-ratio: 4 / 5;
            --hg-border: rgb(var(--color-subtle));
            --hg-border-active: rgb(var(--color-primary));
            --hg-surface: rgb(var(--color-surface));
            --hg-surface-raised: rgb(var(--color-surface-raised));
            display: block;
        }

        @keyframes hg-fade-in {
            from {
                opacity: 0;
            }
        }

        @keyframes hg-spin {
            to {
                transform: rotate(1turn);
            }
        }

        /* The stage: the box of the server image (same ratio, same corners). The
           pictures are framed on white into the ratio, so the plate is white too. */
        [part="main"] {
            position: relative;
            aspect-ratio: var(--hg-ratio);
            background: var(--hg-surface);
            border-radius: var(--hg-radius);
            overflow: hidden;
        }

        /* The track is the scroll region and the one tab stop of the slides
           (a scroll region must be keyboard reachable). Its ring is drawn
           inside its box: the stage clips everything outside it. */
        [part="track"]:focus-visible {
            outline: 2px solid rgb(var(--color-primary));
            outline-offset: -2px;
        }

        /* Where the stage can see the focused track, the ring goes around the
           stage instead, outside the clip and above the slides. */
        @supports selector(:has(*)) {
            /* Replaced by the stage ring below (a transparent outline would
               turn visible in forced colors and draw two rings). */
            [part="track"]:focus-visible {
                outline-style: none;
            }

            [part="main"]:has(> [part="track"]:focus-visible) {
                outline: 2px solid rgb(var(--color-primary));
                outline-offset: 2px;
            }
        }

        /* One slide per view; a native scroll is the swipe, vertical drags stay the page's. */
        [part="track"] {
            display: flex;
            height: 100%;
            overflow-x: auto;
            overflow-y: hidden;
            scroll-snap-type: x mandatory;
            scrollbar-width: none;
            overscroll-behavior-x: contain;
        }

        [part="track"]::-webkit-scrollbar {
            display: none;
        }

        [part="slide"] {
            position: relative;
            flex: 0 0 100%;
            height: 100%;
            scroll-snap-align: start;
            scroll-snap-stop: always;
        }

        [part="slide"][data-type="image"] {
            cursor: zoom-in;
        }

        ::slotted([slot="main"]) {
            display: block;
            width: 100%;
            height: 100%;
        }

        [part="slide"] picture {
            display: block;
            width: 100%;
            height: 100%;
        }

        [part="main-image"] {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: contain;
            user-select: none;
        }

        [part="zoom-overlay"] {
            position: absolute;
            inset: 0;
            display: none;
            background-repeat: no-repeat;
            background-size: calc(var(--hg-zoom-scale) * 100%);
            background-position: var(--origin-x, 50%) var(--origin-y, 50%);
            background-color: var(--hg-surface);
            pointer-events: none;
            opacity: 0;
            transition: opacity var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }

        /* The loupe needs a pointer that hovers precisely (a touch laptop with a
           mouse included); touch screens get the lightbox. */
        @media (hover: hover) and (pointer: fine) {
            [part="zoom-overlay"] {
                display: block;
            }

            [part="zoom-overlay"][data-active="true"] {
                opacity: 1;
            }
        }

        [part="expand-button"] {
            position: absolute;
            bottom: 0.75rem;
            inset-inline-end: 0.75rem;
            width: 2.75rem;
            height: 2.75rem;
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
            transition: background-color var(--hyperion-motion-fast) var(--hyperion-ease-standard), color var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }

        [part="expand-button"]:hover,
        [part="expand-button"]:focus-visible {
            background: var(--hg-surface);
            color: rgb(var(--color-primary));
        }

        [part="expand-button"]:focus-visible {
            outline: 2px solid rgb(var(--color-primary));
            outline-offset: 2px;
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

        /* Shown while the lightbox chunk loads (first open only). */
        [part="spinner"] {
            width: 1rem;
            height: 1rem;
            border: 2px solid currentColor;
            border-block-start-color: transparent;
            border-radius: 9999px;
            animation: hg-spin calc(var(--hyperion-motion-slow) * 2.5) linear infinite;
        }

        [part="status"] {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }

        [part="video"] {
            position: relative;
            width: 100%;
            height: 100%;
            overflow: hidden;
            background: #000;
        }

        [part="video"][data-player] {
            display: flex;
            align-items: center;
        }

        [part="video-frame"] {
            display: block;
            width: 100%;
            aspect-ratio: 16 / 9;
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

        /* Position cue. Below md: a row of dots, 44px high (8px marks in 24px wide
           buttons whose padding makes the 44px hit height). From md: the strip of
           5rem thumbnails, 0.75rem apart, 0.5rem above and below (96px). The
           template's skeleton has the same two heights. A row of dots wider
           than the stage scrolls inside its own box (the page never widens):
           the auto margins center a row that fits and fall to 0 when it does
           not, so the first dot stays reachable. */
        [part="thumbs"] {
            display: flex;
            gap: 0.5rem;
            height: 2.75rem;
            padding: 0;
            overflow-x: auto;
            scrollbar-width: none;
            animation: hg-fade-in var(--hyperion-motion-fast) var(--hyperion-ease-out);
        }

        [part="thumb"]:first-child {
            margin-inline-start: auto;
        }

        [part="thumb"]:last-child {
            margin-inline-end: auto;
        }

        [part="thumb"] {
            position: relative;
            flex: 0 0 1.5rem;
            width: 1.5rem;
            height: 2.75rem;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 0;
            background: transparent;
            border: 0;
            cursor: pointer;
        }

        [part="thumb"]::before {
            content: '';
            width: 0.5rem;
            height: 0.5rem;
            border-radius: 9999px;
            background: rgb(var(--color-muted));
        }

        /* The current dot is wider as well as colored. */
        [part="thumb"][aria-selected="true"]::before {
            width: 1.25rem;
            background: rgb(var(--color-primary));
        }

        [part="thumb"]:focus-visible {
            outline: 2px solid rgb(var(--color-primary));
            outline-offset: -2px;
            border-radius: 0.25rem;
        }

        [part="thumb"] picture,
        [part="thumb-play"] {
            display: none;
        }

        @media (min-width: 768px) {
            [part="thumbs"] {
                justify-content: flex-start;
                gap: 0.75rem;
                height: auto;
                padding: 0.5rem 0.25rem;
                overflow-x: auto;
                scroll-behavior: smooth;
                scrollbar-width: thin;
            }

            [part="thumb"],
            [part="thumb"]:first-child,
            [part="thumb"]:last-child {
                margin-inline: 0;
            }

            [part="thumb"] {
                flex: 0 0 var(--hg-thumb-size);
                width: var(--hg-thumb-size);
                height: var(--hg-thumb-size);
                display: block;
                background: var(--hg-surface-raised);
                border: 2px solid transparent;
                border-radius: 0.5rem;
                overflow: hidden;
                transition: border-color var(--hyperion-motion-fast) var(--hyperion-ease-standard);
            }

            [part="thumb"]::before {
                content: none;
            }

            [part="thumb"]:hover {
                border-color: rgb(var(--color-primary) / 0.4);
            }

            [part="thumb"][aria-selected="true"] {
                border-color: var(--hg-border-active);
            }

            [part="thumb"]:focus-visible {
                outline-offset: 2px;
                border-radius: 0.5rem;
            }

            [part="thumb"] picture {
                display: block;
                width: 100%;
                height: 100%;
            }

            [part="thumb-play"] {
                display: flex;
            }

            [part="thumb"] img {
                display: block;
                width: 100%;
                height: 100%;
                object-fit: cover;
            }

            /* The strip names the current thumbnail itself. */
            [part="status"] {
                display: none;
            }
        }

        @media (forced-colors: active) {
            [part="thumb"]::before {
                forced-color-adjust: none;
                background: CanvasText;
            }

            [part="thumb"][aria-selected="true"]::before {
                background: Highlight;
            }

            [part="thumb"][aria-selected="true"] {
                border-color: Highlight;
            }

            /* Two rules: an engine without :has() drops a list that holds it. */
            [part="track"]:focus-visible {
                outline-color: Highlight;
            }

            [part="main"]:has(> [part="track"]:focus-visible) {
                outline-color: Highlight;
            }
        }
    `,j]);const C="hyperion-gallery";var F;const nt=((F=window.hyperion)==null?void 0:F.define)??((r,t)=>(window.hyperionQueue=window.hyperionQueue||[]).push([r,t]));var m,M;(M=(m=window.hyperion)==null?void 0:m.isClaimed)!=null&&M.call(m,C)||nt(C,S);
//# sourceMappingURL=hyperion-gallery.DWORgUxI.js.map
