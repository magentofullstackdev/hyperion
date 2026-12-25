var I=Object.defineProperty;var O=(u,c,t)=>c in u?I(u,c,{enumerable:!0,configurable:!0,writable:!0,value:t}):u[c]=t;var g=(u,c,t)=>O(u,typeof c!="symbol"?c+"":c,t);import{a as T,i as L,b as p,A as m}from"./entry.B6OuxgVn.js";import{r as q,a as E}from"./header.wVhNo-md.js";const f={requiredPrecision:2,integerRequired:1,decimalSymbol:",",groupSymbol:".",groupLength:3};function S(u,c){return+`${Math.round(`${u}e+${c}`)}e-${c}`}function w(u,c){const t=Math.abs(Number(u));return Number.isNaN(t)?c:t}function N(u,c,t="%s"){const e=Number(u)||0;if(!c||typeof c!="object")return String(t||"%s").replace("%s",e.toFixed(2));const r=w(c.requiredPrecision??f.requiredPrecision,2),i=w(c.integerRequired??f.integerRequired,1),s=c.decimalSymbol??f.decimalSymbol,n=c.groupSymbol??f.groupSymbol,a=Number(c.groupLength??f.groupLength)||f.groupLength,o=e<0?"-":"";let l=String(c.pattern||"%s");l=l.includes("{sign}")?l.replace("{sign}",o):o+l;const h=S(Math.abs(e),r);let d=String(Math.trunc(h));d.length<i&&(d=d.padStart(i,"0"));const b=d.length>a?d.length%a:0,$=new RegExp(`(\\d{${a}})(?=\\d)`,"g"),k=S(Math.abs(h-Number(d)),r),C=(b?d.slice(0,b)+n:"")+d.slice(b).replace($,`$1${n}`)+(r?s+k.toFixed(r).slice(2):"");return l.replace("%s",C).trim()}const M="1",H="2",R="3",F="[data-hyperion-tier-prices]",U="[hx-post], [data-hx-post]",j={ArrowRight:1,ArrowLeft:-1,ArrowDown:1,ArrowUp:-1,Home:"first",End:"last"},G=new Set(["ArrowRight","ArrowLeft"]);function B(u){try{return decodeURIComponent(String(u??""))}catch{return""}}function v(u){if(!u)return[];try{return Array.from(document.querySelectorAll(u))}catch{return[]}}class y extends T{constructor(){super();g(this,"_onSubmit",t=>{if(!this._isOwnForm(t)||!this._getAttributes().length)return;this._autoSelectSingleOptions().length&&(this._clearInvalid(Object.keys(this._selected)),this._commitSelection());const e=this._form();!(!!window.htmx&&e.matches(U))&&!this.validate()&&t.preventDefault()});g(this,"_onConfigRequest",t=>{!this._isOwnForm(t)||!this._getAttributes().length||this.validate()||t.preventDefault()});g(this,"_onGalleryRequest",t=>{var i,s;if(!Object.keys(this._selected).length)return;const e=(i=t==null?void 0:t.detail)==null?void 0:i.productId,r=(s=this._parsedConfig)==null?void 0:s.productId;e!=null&&r!=null&&String(e)!==String(r)||this._dispatchGalleryUpdate()});this.config="",this.galleryTarget="",this.formId="",this.priceCurrencyFormat="$%s",this.priceTarget="",this.summaryTarget="",this.stockTarget="",this.preselectFromUrl=!1,this.selectLabel="Select %1",this.tierPriceLabel="",this.tierSaveLabel="",this.tierListLabel="",this.compact=!1,this._parsedConfig=null,this._selected={},this._currentProductId=null,this._invalid={},this._status={},this._tabStops={},this._serverState=new WeakMap}connectedCallback(){super.connectedCallback(),document.addEventListener("submit",this._onSubmit,!0),document.addEventListener("htmx:configRequest",this._onConfigRequest),document.addEventListener("hyperion:gallery-request",this._onGalleryRequest)}disconnectedCallback(){document.removeEventListener("submit",this._onSubmit,!0),document.removeEventListener("htmx:configRequest",this._onConfigRequest),document.removeEventListener("hyperion:gallery-request",this._onGalleryRequest),super.disconnectedCallback()}updated(){for(const t of this.renderRoot.querySelectorAll(".color-chip"))t.style.backgroundColor=t.dataset.chipColor??"",t.style.backgroundImage=t.dataset.chipImage??""}willUpdate(t){var r;if(!t.has("config"))return;const e=t.get("config")!==void 0;this._parseConfig(),e&&(this._selected={},this._currentProductId=null,this._invalid={},this._status={},this._tabStops={}),!this._applyInitialSelection((r=this._parsedConfig)==null?void 0:r.defaultValues)&&!e&&!this.compact&&this._applyInitialSelection(this._readDeepLink())}_parseConfig(){if(!this.config){this._parsedConfig=null;return}try{const t=JSON.parse(this.config);this._parsedConfig=t&&typeof t=="object"?t:null}catch{this._parsedConfig=null}}_applyInitialSelection(t){if(!t||typeof t!="object"||Object.keys(this._selected).length)return!1;let e=!1;for(const r of this._getAttributes()){const i=t[String(r.id)];i==null||i===""||this._isOptionAvailable(r.id,i)&&(this._selected={...this._selected,[String(r.id)]:String(i)},e=!0)}return e&&(this._autoSelectSingleOptions(),this._commitSelection()),e}_readDeepLink(){const t={},e=this._getAttributes(),r=new URLSearchParams(window.location.search);for(const i of e){const s=i.code&&r.get(String(i.code));s&&(t[String(i.id)]=s)}if(this.preselectFromUrl&&!window.location.hash)for(const i of e){const s=r.get(String(i.id));s&&/^\d+$/.test(s)&&(t[String(i.id)]=s)}for(const i of window.location.hash.slice(1).split("&")){const[s,n]=i.split("=").map(B);s&&n&&(t[s]=n)}return t}_getAttributes(){const t=this._parsedConfig;return!t||!t.attributes?[]:Object.values(t.attributes).sort((e,r)=>Number(e.position??0)-Number(r.position??0))}_getSwatchMeta(t,e){var r,i,s;return((s=(i=(r=this._parsedConfig)==null?void 0:r.swatches)==null?void 0:i[String(t)])==null?void 0:s[String(e)])??null}_getOption(t,e){var i,s;const r=(s=(i=this._parsedConfig)==null?void 0:i.attributes)==null?void 0:s[String(t)];return r?(r.options??[]).find(n=>String(n.id)===String(e))??null:null}_productsOf(t){return((t==null?void 0:t.products)??[]).map(String)}_getCompatibleProductIds(t=null){const e=this._parsedConfig;if(!e||!e.attributes)return[];let r=null;for(const[i,s]of Object.entries(this._selected)){if(t!==null&&String(i)===String(t))continue;const n=this._getOption(i,s);if(!n)continue;const a=new Set(this._productsOf(n));r=r===null?a:new Set([...r].filter(o=>a.has(o)))}if(r===null){r=new Set;for(const i of Object.values(e.attributes))for(const s of i.options??[])for(const n of this._productsOf(s))r.add(n)}return[...r]}_isOptionAvailable(t,e){const r=this._productsOf(this._getOption(t,e));if(!r.length)return!1;const i=new Set(this._getCompatibleProductIds(t));return r.some(s=>i.has(s))}_resolveUniqueProduct(){const t=this._getAttributes();return!t.length||t.some(e=>!this._selected[String(e.id)])?null:this._getCompatibleProductIds()[0]??null}_getPrices(t){var e,r;return t?((r=(e=this._parsedConfig)==null?void 0:e.optionPrices)==null?void 0:r[String(t)])??null:null}_getFinalPriceAmount(t){var i,s;const e=this._getPrices(t);if(!e)return null;const r=((i=e.finalPrice)==null?void 0:i.amount)??((s=e.basePrice)==null?void 0:s.amount)??null;return r==null?null:Number(r)}_getBasePriceAmount(t){var i;const e=this._getPrices(t);if(!e)return null;const r=(i=e.basePrice)==null?void 0:i.amount;return r==null?this._getFinalPriceAmount(t):Number(r)}_getOldPriceAmount(t){var n;const e=this._getPrices(t);if(!e)return null;const r=(n=e.oldPrice)==null?void 0:n.amount;if(r==null)return null;const i=Number(r),s=this._getFinalPriceAmount(t);return s==null||!(i>s)?null:i}_getTierPrices(t){var r;const e=(r=this._getPrices(t))==null?void 0:r.tierPrices;return Array.isArray(e)?e:[]}_formatPrice(t){if(t==null)return"";const e=this._parsedConfig;return N(t,e==null?void 0:e.priceFormat,(e==null?void 0:e.currencyFormat)||this.priceCurrencyFormat||"$%s")}_buildPriceHtml(t,{exclTaxLabel:e=null}={}){const r=this._getFinalPriceAmount(t);if(r==null)return"";const i=this._getOldPriceAmount(t),s=[`<span class="font-bold text-secondary">${this._escape(this._formatPrice(r))}</span>`];return i!=null&&s.push(` <span class="line-through font-bold text-secondary">${this._escape(this._formatPrice(i))}</span>`),s.push(...this._priceLines(t,{exclTaxLabel:e})),s.join("")}_priceLines(t,{exclTaxLabel:e=null}={}){const r=[];if(e!==null){const i=this._formatPrice(this._getBasePriceAmount(t)),s=e?`${e}: ${i}`:i;r.push(`<span class="block text-sm font-normal text-muted" data-hyperion-price-excl-tax>${this._escape(s)}</span>`)}return r}_escape(t){return String(t).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;")}_imagesOf(t){var i,s;const e=this._parsedConfig;let r=(i=e==null?void 0:e.images)==null?void 0:i[String(t)];return Number.isInteger(r)&&(r=(s=e.imageSets)==null?void 0:s[r]),Array.isArray(r)?r:[]}_getMainImage(t){if(!t)return null;const e=this._imagesOf(t);return e.length?e.find(r=>r.isMain)??e[0]:null}_getImagesForProduct(t){return t?this._imagesOf(t).map((e,r)=>({thumb:e.thumb||e.img||e.full||"",img:e.img||e.full||e.thumb||"",full:e.full||e.img||e.thumb||"",caption:String(e.caption??e.label??""),isMain:!!(e.isMain??r===0),position:Number.isFinite(+e.position)?+e.position:0,sources:Array.isArray(e.sources)?e.sources:[],fullW:e.fullW??null,fullH:e.fullH??null})):[]}_resolveImageProduct(){return this._currentProductId?this._currentProductId:Object.keys(this._selected).length?this._getCompatibleProductIds()[0]??null:null}_toggleOption(t,e){var n;const r=String(t),i=this._selected;if(this._tabStops={...this._tabStops,[r]:String(e)},i[r]===String(e))this._selected={...i},delete this._selected[r],this._commitSelection();else if(!this._selectOption(t,e))return;const s={};for(const a of this._getAttributes()){const o=String(a.id);(o===r||i[o]!==this._selected[o])&&(s[o]=((n=this._getOption(o,this._selected[o]))==null?void 0:n.label)??this._selectText(a))}this._status={...this._status,...s}}_selectOption(t,e){const r=String(t);let i=this._productsOf(this._getOption(t,e));if(!i.length)return!1;const s={[r]:String(e)};for(const n of this._getAttributes()){const a=String(n.id),o=this._selected[a];if(a===r||!o)continue;const l=this._productsOf(this._getOption(a,o)).filter(h=>i.includes(h));l.length&&(s[a]=o,i=l)}return this._selected=s,this._clearInvalid([r,...this._autoSelectSingleOptions(r)]),this._commitSelection(),!0}_autoSelectSingleOptions(t=null){const e=[];let r=!0;for(;r;){r=!1;for(const i of this._getAttributes()){const s=String(i.id);if(this._selected[s]||s===t)continue;const n=(i.options??[]).filter(a=>this._isOptionAvailable(s,a.id));n.length===1&&(this._selected={...this._selected,[s]:String(n[0].id)},e.push(s),r=!0)}}return e}_selectText(t){return String(this.selectLabel||"Select %1").replace("%1",String((t==null?void 0:t.label)??""))}_clearInvalid(t){if(!t.some(r=>this._invalid[r]))return;const e={...this._invalid};t.forEach(r=>delete e[r]),this._invalid=e}_commitSelection(){this._currentProductId=this._resolveUniqueProduct(),this._syncHiddenInputs(),this._syncGallery(),this._dispatchGalleryUpdate(),this._syncLightDomPrice(),this._syncTierPrices(),this._syncSummary(),this._syncStockNotice(),this._emitChange()}_form(){return this.formId?document.getElementById(this.formId):null}_isOwnForm(t){var r;const e=this._form();return!!e&&(t.target===e||((r=t.detail)==null?void 0:r.elt)===e)}validate(){var n,a;const t=this._getAttributes().filter(o=>!this._selected[String(o.id)]);if(!t.length)return!0;const e={};t.forEach(o=>{e[String(o.id)]=!0}),this._invalid=e;const r=t[0],i=(r.options??[])[0];i&&(this._tabStops={...this._tabStops,[String(r.id)]:String(i.id)});const s=(n=this.shadowRoot)==null?void 0:n.querySelector(`[part="attribute-group"][data-attribute-id="${String(r.id)}"] [part="swatch-item"]`);return s&&((a=s.scrollIntoView)==null||a.call(s,{block:"center",behavior:E()}),s.focus({preventScroll:!0})),!1}_dispatchGalleryUpdate(){var r;const t=(r=this._parsedConfig)==null?void 0:r.productId,e={productId:t==null||t===""?null:Number(t),images:this._getImagesForProduct(this._resolveImageProduct())};document.dispatchEvent(new CustomEvent("hyperion:gallery-update",{bubbles:!0,composed:!0,detail:e}))}_syncHiddenInputs(){const t=this.formId?this._form():document;for(const e of this._getAttributes()){const r=t==null?void 0:t.querySelector(`input[name="super_attribute[${e.id}]"]`);r&&(r.value=this._selected[String(e.id)]??"")}}_syncGallery(){var s,n;const t=this.galleryTarget?document.querySelector(this.galleryTarget):(s=this.closest("article"))==null?void 0:s.querySelector("[data-tile-image]");if(!t)return;const e=((n=t.parentElement)==null?void 0:n.tagName)==="PICTURE"?t.parentElement:null;this._serverState.has(t)||this._serverState.set(t,{src:t.getAttribute("src"),srcset:t.getAttribute("srcset"),alt:t.getAttribute("alt"),sources:e?Array.from(e.querySelectorAll("source")):[]});const r=this._getMainImage(this._resolveImageProduct());if(!r){this._restoreImage(t,e);return}const i=r.img||r.full||r.thumb;i&&(e==null||e.querySelectorAll("source").forEach(a=>a.remove()),t.src=i,t.removeAttribute("srcset")),(r.caption||r.label)&&(t.alt=r.caption||r.label)}_restoreImage(t,e){const r=this._serverState.get(t);if(!r||t.getAttribute("src")===r.src)return;e&&r.sources.forEach(s=>e.insertBefore(s,t));const i=(s,n)=>n==null?t.removeAttribute(s):t.setAttribute(s,n);i("src",r.src),i("srcset",r.srcset),i("alt",r.alt)}_getMsrp(t){var s,n,a,o;if(!t)return null;const e=(n=(s=this._parsedConfig)==null?void 0:s.msrp)==null?void 0:n[String(t)];if(!e)return null;const r=(o=(a=this._getPrices(t))==null?void 0:a.msrpPrice)==null?void 0:o.amount;return{amount:r==null?null:Number(r),gesture:!!e.gesture,message:String(e.message||"")}}_rememberServerHtml(t){if(!this._serverState.has(t)){const e=t.querySelector('[data-price-type="basePrice"]');this._serverState.set(t,{html:t.innerHTML,exclTaxLabel:e?String(e.getAttribute("data-label")??""):null})}return this._serverState.get(t)}_writePriceHtml(t,e,r){e.written!==r&&(t.innerHTML=r,e.written=r)}_syncLightDomPrice(){if(!this.priceTarget)return;const t=this._currentProductId,e=this._getFinalPriceAmount(t);for(const r of v(this.priceTarget)){const i=this._rememberServerHtml(r);if(e==null){r.innerHTML!==i.html&&(r.innerHTML=i.html),i.written=null;continue}const s=this._getMsrp(t);if(s){this._syncMapPrice(r,s,e,i);continue}this._writePriceHtml(r,i,this._buildPriceHtml(t,{exclTaxLabel:i.exclTaxLabel}))}}_syncMapPrice(t,e,r,i={}){const s=e.amount==null?"":this._formatPrice(e.amount),n=this._formatPrice(r),a=t.querySelector("[data-hyperion-msrp]");if(a){i.written=null;const h=a.querySelector(".map-old-price .price")??a.querySelector(".map-old-price");h&&s&&h.textContent!==s&&(h.textContent=s),a.querySelectorAll("hyperion-msrp-popup").forEach(d=>{typeof d.setActualPriceHtml=="function"&&d.setActualPriceHtml(`<span class="price">${this._escape(n)}</span>`)});return}const o=s?`<span class="old-price map-old-price line-through font-bold text-muted">${this._escape(s)}</span> `:"",l=this._escape(e.message||(e.gesture?this._label("clickForPrice","Click for price"):""));this._writePriceHtml(t,i,`<div data-hyperion-msrp="${e.gesture?"gesture":"message"}">${o}<span class="msrp-message text-sm text-secondary">${l}</span></div>`)}_syncTierPrices(){if(this.compact||!this.tierPriceLabel)return;const t=document.querySelector(F);if(!t)return;const e=this._rememberServerHtml(t),r=this._currentProductId;if(!r){t.innerHTML!==e.html&&(t.innerHTML=e.html);return}const i=this._getMsrp(r)?[]:this._getTierPrices(r);if(!i.length){t.innerHTML="";return}const s=i.map(n=>{const a=Number(n.qty),o=String(this.tierPriceLabel).replace("%1",String(a)).replace("%2",this._formatPrice(Number(n.price))),l=Math.round(n.percentage),h=l>0?` <span class="font-semibold text-success-strong">${this._escape(String(this.tierSaveLabel).replace("%1",String(l)))}</span>`:"";return`<li>${this._escape(o)}${h}</li>`});t.innerHTML=`<ul class="space-y-1 rounded-lg border border-subtle bg-surface-raised px-4 py-3 text-sm text-secondary" aria-label="${this._escape(this.tierListLabel)}">${s.join("")}</ul>`}_syncSummary(){if(!this.summaryTarget)return;const t=this._getAttributes().map(e=>{var r;return(r=this._getOption(e.id,this._selected[String(e.id)]))==null?void 0:r.label}).filter(e=>e);for(const e of v(this.summaryTarget))e.textContent=t.join(" / ")}_label(t,e){var i,s;const r=(s=(i=this._parsedConfig)==null?void 0:i.labels)==null?void 0:s[t];return typeof r=="string"&&r!==""?r:e}_getStockRecord(t){var r,i;if(!t)return null;const e=(i=(r=this._parsedConfig)==null?void 0:r.stockNotices)==null?void 0:i[String(t)];return e&&typeof e=="object"?e:null}_getStockNotice(t){var r;const e=(r=this._getStockRecord(t))==null?void 0:r.text;return typeof e=="string"?e:""}_getStockState(t){var r;const e=(r=this._getStockRecord(t))==null?void 0:r.state;return typeof e=="string"&&e!==""?e:"in_stock"}_syncStockNotice(){if(!this.stockTarget)return;const t=document.querySelector(this.stockTarget);if(!t)return;const e=this._getStockNotice(this._currentProductId);t.textContent=e,t.hidden=e===""}_emitChange(){var i,s;const t=this._currentProductId,e=this._getFinalPriceAmount(t),r=t?String(((s=(i=this._parsedConfig)==null?void 0:i.skus)==null?void 0:s[String(t)])??""):"";this.dispatchEvent(new CustomEvent("hyperion-swatch-change",{bubbles:!0,composed:!0,detail:{superAttributes:{...this._selected},price:e,sku:r,productId:t?Number(t):null,image:this._getMainImage(t),stockNotice:this._getStockNotice(t),state:this._getStockState(t)}}))}_tabStop(t){const r=(t.options??[]).map(n=>String(n.id)),i=String(t.id),s=this._tabStops[i]??this._selected[i];return s&&r.includes(s)?s:r[0]??null}_onKeydown(t){var h,d;const e=(d=(h=t.target).closest)==null?void 0:d.call(h,'[part="swatch-item"]'),r=j[t.key];if(!e||r===void 0||t.altKey||t.ctrlKey||t.metaKey)return;t.preventDefault();const i=Array.from(e.parentElement.children),s=i.length-1,n=i.indexOf(e),o=G.has(t.key)&&getComputedStyle(this).direction==="rtl"?-r:r,l=r==="first"?i[0]:r==="last"?i[s]:i[(n+o+i.length)%i.length];this._tabStops={...this._tabStops,[e.dataset.attributeId]:l.dataset.optionId},l.focus()}render(){const t=this._getAttributes();if(!t.length)return p`<slot></slot>`;let e=m;if(!this.priceTarget){const r=this._getFinalPriceAmount(this._currentProductId),i=this._getOldPriceAmount(this._currentProductId);r!=null&&i!=null?e=p`
                    <p part="price-display" aria-live="polite">
                        <span class="final">${this._formatPrice(r)}</span>
                        <span class="old" aria-label="${this._label("regularPrice","Regular Price")}">${this._formatPrice(i)}</span>
                    </p>
                `:r!=null&&(e=p`<p part="price-display" aria-live="polite">${this._formatPrice(r)}</p>`)}return p`
            <div part="swatch-list" @keydown=${this._onKeydown}>
                ${t.map(r=>this._renderAttributeGroup(r))}
                ${e}
            </div>
        `}_renderAttributeGroup(t){const e=String(t.id),r=this._getOption(e,this._selected[e]),i=!!this._invalid[e],s=`swatch-label-${e}`,n=`swatch-message-${e}`,a=this._tabStop(t);return p`
            <div part="attribute-group"
                 role="radiogroup"
                 aria-labelledby=${s}
                 aria-describedby=${n}
                 aria-required="true"
                 aria-invalid=${i?"true":m}
                 data-attribute-id=${e}>
                <div part="attribute-label">
                    <span id=${s}>${t.label||""}</span>
                    ${r?p`<span class="selected-option">${r.label}</span>`:m}
                </div>
                <div part="options">
                    ${(t.options??[]).map(o=>this._renderSwatchOption(t,o,a))}
                </div>
                <span class="sr-only" aria-live="polite">${this._status[e]??""}</span>
                <p part="message" id=${n} role="alert" class=${this.compact?"sr-only":m}>${i?this._selectText(t):""}</p>
            </div>
        `}_renderSwatchOption(t,e,r){const i=this._isOptionAvailable(t.id,e.id),s=String(this._selected[String(t.id)])===String(e.id),n=this._getSwatchMeta(t.id,e.id),a=n?String(n.type??""):"",o=n?String(n.value??""):"",l=String(e.label??"");let h;if(a===M&&o)h=p`
                <span class="color-chip" data-chip-color=${o} aria-hidden="true"></span>
                <span class="sr-only">${l}</span>
            `;else if(a===H&&o){const d=o.startsWith("http")||o.startsWith("/")?o:`/media/attribute/swatch/${o}`;h=p`
                <span class="color-chip" data-chip-image=${`url("${d.replaceAll('"',"%22")}")`} aria-hidden="true"></span>
                <span class="sr-only">${l}</span>
            `}else a===R&&o?h=p`<span>${o}</span>`:h=p`<span>${l}</span>`;return p`
            <button
                type="button"
                part="swatch-item"
                role="radio"
                aria-checked=${s?"true":"false"}
                aria-disabled=${i?m:"true"}
                tabindex=${String(e.id)===r?"0":"-1"}
                data-available=${i?"true":"false"}
                data-attribute-id=${t.id}
                data-option-id=${e.id}
                data-swatch-type=${a}
                @click=${()=>this._toggleOption(t.id,e.id)}>
                ${h}
            </button>
        `}}g(y,"properties",{config:{type:String},galleryTarget:{type:String,attribute:"gallery-target"},formId:{type:String,attribute:"form-id"},priceCurrencyFormat:{type:String,attribute:"price-currency-format"},priceTarget:{type:String,attribute:"price-target"},summaryTarget:{type:String,attribute:"summary-target"},stockTarget:{type:String,attribute:"stock-target"},preselectFromUrl:{type:Boolean,attribute:"preselect-from-url"},selectLabel:{type:String,attribute:"select-label"},tierPriceLabel:{type:String,attribute:"tier-price-label"},tierSaveLabel:{type:String,attribute:"tier-save-label"},tierListLabel:{type:String,attribute:"tier-list-label"},compact:{type:Boolean,reflect:!0},_parsedConfig:{state:!0},_selected:{state:!0},_currentProductId:{state:!0},_invalid:{state:!0},_status:{state:!0},_tabStops:{state:!0}}),g(y,"styles",[L`
        :host {
            --swatch-size: 2rem;
            --swatch-border-radius: 0.25rem;
            --swatch-selected-border-color: rgb(var(--color-primary));
            --swatch-border-color: rgb(var(--color-subtle));
            --swatch-chip-border-color: rgb(var(--color-field));
            --swatch-text-color: rgb(var(--color-secondary));
            --swatch-focus-ring-color: rgb(var(--color-primary));
            --swatch-message-color: rgb(var(--color-error-strong));
            --swatch-unavailable-opacity: 0.4;
            display: block;
        }

        [part="swatch-list"] {
            display: flex;
            flex-direction: column;
            gap: 1rem;
        }

        :host([compact]) [part="swatch-list"] {
            gap: 0.375rem;
        }

        [part="attribute-group"] {
            display: flex;
            flex-direction: column;
        }

        [part="attribute-label"] {
            font-weight: 600;
            font-size: 0.875rem;
            color: var(--swatch-text-color);
            display: flex;
            align-items: center;
            gap: 0.5rem;
        }

        [part="attribute-label"] .selected-option {
            font-weight: 400;
            color: var(--swatch-text-color);
        }

        :host([compact]) [part="attribute-label"],
        :host([compact]) [part="price-display"] {
            display: none;
        }

        [part="options"] {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem;
        }

        [part="message"] {
            margin: 0;
            min-height: 1.25rem;
            font-size: 0.875rem;
            line-height: 1.25rem;
            font-weight: 500;
            color: var(--swatch-message-color);
        }

        [part="swatch-item"] {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: var(--swatch-size);
            height: var(--swatch-size);
            padding: 0 0.75rem;
            background: transparent;
            border: 1px solid var(--swatch-border-color);
            border-radius: var(--swatch-border-radius);
            color: var(--swatch-text-color);
            cursor: pointer;
            font: inherit;
            font-size: 0.875rem;
            transition: border-color var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }

        [part="swatch-item"][aria-checked="true"] {
            border-color: var(--swatch-selected-border-color);
            border-width: 2px;
            padding: 0 calc(0.75rem - 1px);
        }

        [part="swatch-item"][data-swatch-type="1"],
        [part="swatch-item"][data-swatch-type="2"] {
            border: 0;
            padding: 0;
            min-width: 0;
        }

        [part="swatch-item"][data-swatch-type="1"][aria-checked="true"] .color-chip,
        [part="swatch-item"][data-swatch-type="2"][aria-checked="true"] .color-chip {
            box-shadow: 0 0 0 2px var(--swatch-selected-border-color);
        }

        [part="swatch-item"]:focus-visible {
            outline: 2px solid var(--swatch-focus-ring-color);
            outline-offset: 2px;
        }

        [part="swatch-item"][data-available="false"] {
            opacity: var(--swatch-unavailable-opacity);
            cursor: not-allowed;
            text-decoration: line-through;
        }

        [part="swatch-item"][data-available="false"][data-swatch-type="1"]::after,
        [part="swatch-item"][data-available="false"][data-swatch-type="2"]::after {
            content: '';
            position: absolute;
            inset-block-start: 50%;
            inset-inline: 0.125rem;
            border-block-start: 2px solid var(--swatch-text-color);
            rotate: -45deg;
        }

        [part="swatch-item"] .color-chip {
            display: inline-block;
            width: calc(var(--swatch-size) - 0.625rem);
            height: calc(var(--swatch-size) - 0.625rem);
            border-radius: 9999px;
            border: 1px solid var(--swatch-chip-border-color);
            background-size: cover;
            background-position: center;
        }

        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            margin: -1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
        }

        [part="price-display"] {
            font-weight: 700;
            font-size: 1.125rem;
            color: var(--swatch-text-color);
            margin: 0;
            display: inline-flex;
            align-items: baseline;
            gap: 0.5rem;
        }

        [part="price-display"] .old {
            text-decoration: line-through;
        }

        @media (forced-colors: active) {
            .color-chip {
                forced-color-adjust: none;
                border: 1px solid CanvasText;
            }

            [aria-checked="true"] {
                outline: 2px solid Highlight;
                outline-offset: 2px;
            }

            [aria-checked="true"] .color-chip {
                outline: 2px solid Highlight;
                outline-offset: 1px;
            }

            [data-available="false"],
            [data-available="false"] .color-chip {
                border-style: dashed;
            }
        }
    `,q]);const P="hyperion-swatches";var A;const D=((A=window.hyperion)==null?void 0:A.define)??((u,c)=>(window.hyperionQueue=window.hyperionQueue||[]).push([u,c]));var _,x;(x=(_=window.hyperion)==null?void 0:_.isClaimed)!=null&&x.call(_,P)||D(P,y);
//# sourceMappingURL=hyperion-swatches.BeVJFJ8x.js.map
