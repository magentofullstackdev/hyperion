var b=Object.defineProperty;var g=(i,e,t)=>e in i?b(i,e,{enumerable:!0,configurable:!0,writable:!0,value:t}):i[e]=t;var d=(i,e,t)=>g(i,typeof e!="symbol"?e+"":e,t);import{A as a,b as n}from"./entry.bDwYhumc.js";import{H as y}from"./header.D_ogN3qQ.js";const _="hyperion:captcha-change",v="hyperion:captcha-refresh-error",S={root:"",label:"",requiredMark:"",row:"",image:"",reload:"",input:"",caseNote:"",error:""},$="[data-hyperion-captcha-image]",E="[data-hyperion-captcha-input]",A="[data-hyperion-captcha-reload]",w="[data-hyperion-captcha-error]";let C=0;function I(i,e){return(i.getAttribute("aria-describedby")??"").split(/\s+/).filter(t=>t&&t!==e)}const h=class h extends y{constructor(){super(),this._adopted=null,this._generation=0,this._uid=`hyperion-captcha-${++C}`,this.formId="",this.refreshUrl="",this.imageSrc="",this.imageWidth=0,this.imageHeight=0,this.caseSensitive=!1,this.required=!1,this.name="",this.label="Please type the letters and numbers below",this.reloadLabel="Reload captcha",this.caseNote="The code is case sensitive.",this.error="",this._onInput=this._onInput.bind(this),this._onClick=this._onClick.bind(this)}get value(){var e;return((e=this._input())==null?void 0:e.value)??""}connectedCallback(){this._adopted===null&&(this._adopted=this._image()!==null&&this._input()!==null),super.connectedCallback(),this.addEventListener("input",this._onInput),this.addEventListener("click",this._onClick)}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener("input",this._onInput),this.removeEventListener("click",this._onClick)}focus(e){const t=this._input();if(t){t.focus(e);return}super.focus(e)}clear(){const e=this._input();!e||e.value===""||(e.value="",this._emitChange())}async refresh(){if(!this.refreshUrl||!this.formId)return!1;const e=++this._generation;this._setBusy(!0);try{const t=await fetch(this.refreshUrl,{method:"POST",credentials:"same-origin",headers:{"X-Requested-With":"XMLHttpRequest",Accept:"application/json"},body:new URLSearchParams({formId:this.formId})});if(!t.ok)throw new Error(`CAPTCHA refresh answered ${t.status}`);const r=await t.json(),s=typeof(r==null?void 0:r.imgSrc)=="string"?r.imgSrc:"";if(e!==this._generation)return!1;if(!s)throw new Error("CAPTCHA refresh answered no image");return this._applyImage(s),this.clear(),!0}catch{return e!==this._generation||this.dispatchEvent(new CustomEvent(v,{detail:{formId:this.formId},bubbles:!0,composed:!0})),!1}finally{e===this._generation&&this._setBusy(!1)}}render(){if(this._adopted)return a;const e=this.constructor.classes,t=`${this._uid}-input`,r=`${this._uid}-note`,s=`${this._uid}-error`,m=[this.caseSensitive?r:"",this.error?s:""].filter(Boolean).join(" ");return n`
            <div class=${e.root}>
                <label for=${t} class=${e.label}>
                    ${this.label}
                    ${this.required?n`<span aria-hidden="true" class=${e.requiredMark}>*</span>`:a}
                </label>
                <div class=${e.row}>
                    <img
                        data-hyperion-captcha-image
                        class=${e.image}
                        src=${this.imageSrc||a}
                        width=${this.imageWidth||a}
                        height=${this.imageHeight||a}
                        alt=${this.label}
                    />
                    <button type="button" data-hyperion-captcha-reload class=${e.reload}>
                        ${this.reloadLabel}
                    </button>
                </div>
                <input
                    type="text"
                    id=${t}
                    data-hyperion-captcha-input
                    name=${this.name||`captcha[${this.formId}]`}
                    class=${e.input}
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck="false"
                    ?required=${this.required}
                    aria-invalid=${this.error?"true":a}
                    aria-describedby=${m||a}
                />
                ${this.caseSensitive?n`<p id=${r} class=${e.caseNote}>${this.caseNote}</p>`:a}
                ${this.error?n`<p id=${s} data-hyperion-captcha-error class=${e.error}>${this.error}</p>`:a}
            </div>
        `}firstUpdated(e){var t;(t=this._image())!=null&&t.getAttribute("src")||this.refresh()}updated(e){this._adopted&&(e.has("imageSrc")&&this.imageSrc&&this._applyImage(this.imageSrc),e.has("error")&&this._syncAdoptedError())}_image(){return this.querySelector($)}_input(){return this.querySelector(E)??this.querySelector('input[type="text"]')}_reload(){return this.querySelector(A)}_applyImage(e){var t;if(this._adopted){(t=this._image())==null||t.setAttribute("src",e);return}this.imageSrc=e}_setBusy(e){const t=this._reload();t&&(e?t.setAttribute("aria-disabled","true"):t.removeAttribute("aria-disabled"))}_syncAdoptedError(){const e=this._input();if(!e)return;const t=`${this._uid}-error`;let r=this.querySelector(w);if(!r&&this.error&&(r=document.createElement("p"),r.id=t,r.setAttribute("data-hyperion-captcha-error",""),r.className=this.constructor.classes.error,e.insertAdjacentElement("afterend",r)),!r)return;r.id||(r.id=t),r.textContent=this.error,r.hidden=!this.error;const s=I(e,r.id);this.error?(s.push(r.id),e.setAttribute("aria-invalid","true")):e.removeAttribute("aria-invalid"),s.length?e.setAttribute("aria-describedby",s.join(" ")):e.removeAttribute("aria-describedby")}_emitChange(){this.dispatchEvent(new CustomEvent(_,{detail:{formId:this.formId,value:this.value},bubbles:!0,composed:!0}))}_onInput(e){e.target===this._input()&&this._emitChange()}_onClick(e){const t=this._reload();!t||!(e.target instanceof Node)||!t.contains(e.target)||(e.preventDefault(),t.getAttribute("aria-disabled")!=="true"&&this.refresh())}};h.properties={formId:{type:String,attribute:"form-id"},refreshUrl:{type:String,attribute:"refresh-url"},imageSrc:{type:String,attribute:"image-src"},imageWidth:{type:Number,attribute:"image-width"},imageHeight:{type:Number,attribute:"image-height"},caseSensitive:{type:Boolean,attribute:"case-sensitive"},required:{type:Boolean},name:{type:String},label:{type:String},reloadLabel:{type:String,attribute:"reload-label"},caseNote:{type:String,attribute:"case-note"},error:{type:String}},h.classes=S;let c=h;class f extends c{}d(f,"classes",{root:"space-y-2",label:"block text-sm font-medium text-secondary",requiredMark:"text-error",row:"flex flex-wrap items-center gap-3",image:"rounded border border-subtle bg-surface-raised",reload:"text-sm font-medium text-primary hover:text-primary-hover underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-primary rounded aria-disabled:opacity-60 aria-disabled:cursor-wait",input:"w-full px-4 py-2.5 border border-subtle rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none text-sm",caseNote:"text-xs text-muted",error:"text-sm text-error"});const u="hyperion-captcha";var l;const x=((l=window.hyperion)==null?void 0:l.define)??((i,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([i,e]));var o,p;(p=(o=window.hyperion)==null?void 0:o.isClaimed)!=null&&p.call(o,u)||x(u,f);
//# sourceMappingURL=hyperion-captcha.Ctti0Pvv.js.map
