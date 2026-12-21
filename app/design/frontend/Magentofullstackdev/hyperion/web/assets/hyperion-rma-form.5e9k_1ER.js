var F=Object.defineProperty;var C=(n,e,t)=>e in n?F(n,e,{enumerable:!0,configurable:!0,writable:!0,value:t}):n[e]=t;var g=(n,e,t)=>C(n,typeof e!="symbol"?e+"":e,t);import{A as u,b as h,g as q,f as E,D as y}from"./entry.DN6pBYWq.js";import{H as L,b as I}from"./header.B_QJSCcl.js";let k=0;function $(n){if(!n)return{};try{const e=JSON.parse(n);return e&&typeof e=="object"&&!Array.isArray(e)?e:{}}catch{return{}}}function m(n,...e){return String(n??"").replace(/%(\d+)/g,(t,i)=>{const r=e[Number(i)-1];return r===void 0?t:String(r)})}function O(n){const e=Number(n)||0;return e<1024?`${e} B`:e<1024*1024?`${(e/1024).toFixed(1)} KB`:`${(e/(1024*1024)).toFixed(1)} MB`}function T(n){const e=String(n??""),t=e.lastIndexOf(".");return t>0&&t<e.length-1?e.slice(t+1).toLowerCase():""}class v extends L{constructor(){super(),this.mode="create",this.config="",this.labels="",this._items=null,this._selected=new Set,this._selectionError=!1,this._files=[],this._pending=[],this._sending=!1,this._generation=0,this._uploadSeq=0,this._wired=!1,this._uid=`hyperion-rma-${++k}`,this._onOrderChange=this._onOrderChange.bind(this),this._onFileChange=this._onFileChange.bind(this),this._onSubmit=this._onSubmit.bind(this)}render(){return u}connectedCallback(){super.connectedCallback(),this._wire()}firstUpdated(e){super.firstUpdated(e),this._wire()}_wire(){var e,t;if(!this._wired&&(this._form=this.querySelector("form"),!!this._form&&(this._wired=!0,this._order=this.querySelector("[data-hyperion-rma-order]"),this._fileInput=this.querySelector("[data-hyperion-rma-file]"),this._form.addEventListener("submit",this._onSubmit),(e=this._order)==null||e.addEventListener("change",this._onOrderChange),(t=this._fileInput)==null||t.addEventListener("change",this._onFileChange),this.mode!=="comment"))){const i=this._order?this._order.value:String(this._config.preloadOrderId??"");i&&this.loadItems(i)}}disconnectedCallback(){var e,t,i;super.disconnectedCallback(),this._wired&&(this._wired=!1,(e=this._form)==null||e.removeEventListener("submit",this._onSubmit),(t=this._order)==null||t.removeEventListener("change",this._onOrderChange),(i=this._fileInput)==null||i.removeEventListener("change",this._onFileChange))}get _config(){return $(this.config)}get _labels(){return $(this.labels)}_label(e){const t=this._labels[e];return typeof t=="string"?t:""}_part(e){return this.querySelector(`[data-hyperion-rma-${e}]`)}_say(e,t){if(!e)return;const i=String(t??"");if(i!==""&&e.textContent===i){e.textContent="",requestAnimationFrame(()=>{e.textContent=i});return}e.textContent=i}_setStatus(e){this._say(this._part("items-status"),e)}_setAlert(e){this._say(this._part("alert"),e)}_setFileAlert(e){this._say(this._part("file-alert"),e),this._fileInput&&(e?this._fileInput.setAttribute("aria-invalid","true"):this._fileInput.removeAttribute("aria-invalid"))}_onOrderChange(){this.loadItems(this._order?this._order.value:"")}async loadItems(e){var s;const t=++this._generation;if(this._setAlert(""),this._selectionError=!1,(s=this._order)==null||s.removeAttribute("aria-invalid"),this._selected=new Set,this._items=null,!e){this._setStatus(this._label("selectOrder"));return}this._setStatus(this._label("loading"));let i;try{const a=new URL(String(this._config.itemsAjaxUrl??""),window.location.href);a.searchParams.set("order_id",String(e));const o=await fetch(a.toString(),{headers:{"X-Requested-With":"XMLHttpRequest",Accept:"application/json"},credentials:"same-origin"});if(!o.ok)throw new Error(`HTTP ${o.status}`);i=await o.json()}catch{if(t!==this._generation)return;this._failLoad(this._label("loadError"));return}if(t!==this._generation)return;if(!i||typeof i!="object"){this._failLoad(this._label("loadError"));return}if(i.error){this._failLoad(String(i.error));return}const r=Array.isArray(i.items)?i.items:[];this._items=r,this._setStatus(this._label(r.length?"loaded":"empty"))}_failLoad(e){var t;this._items=null,this._setStatus(""),(t=this._order)==null||t.setAttribute("aria-invalid","true"),this._setAlert(e)}_toggleItem(e,t){const i=new Set(this._selected);t?i.add(e):i.delete(e),this._selected=i,t&&this._selectionError&&(this._selectionError=!1,this._setAlert(""))}_itemsTemplate(){var a;const e=this._items;if(!e||!e.length)return u;const t=this._uid,i=Array.isArray(this._config.conditions)?this._config.conditions:[],r=((a=this._part("alert"))==null?void 0:a.id)||"",s="border border-field rounded-lg bg-surface text-sm text-secondary focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary disabled:opacity-60 disabled:cursor-not-allowed";return h`<div class="overflow-x-auto" role="region" tabindex="0"
                aria-labelledby="${t}-caption">
            <table class="hyperion-order-table" data-hyperion-rma-items-table>
                <caption id="${t}-caption" class="pb-2 text-start text-sm font-medium text-secondary">${this._label("items")}</caption>
                <thead>
                    <tr>
                        <th scope="col" id="${t}-col-select">${this._label("select")}</th>
                        <th scope="col">${this._label("product")}</th>
                        <th scope="col">${this._label("sku")}</th>
                        <th scope="col" id="${t}-col-qty">${this._label("quantity")}</th>
                        <th scope="col" id="${t}-col-condition">${this._label("condition")}</th>
                    </tr>
                </thead>
                <tbody>${e.map(o=>{const d=String(o.order_item_id??""),l=`${t}-item-${d}`,c=!!o.is_eligible,f=c&&this._selected.has(d),b=Math.max(0,Number(o.qty_available)||0),A=this._selectionError&&c;return h`<tr data-hyperion-rma-item=${d}>
                        <td>
                            <input type="checkbox"
                                   id="${l}-select"
                                   name="items[${d}][selected]"
                                   value="1"
                                   class="h-5 w-5 rounded border-field text-primary focus:ring-2 focus:ring-primary disabled:cursor-not-allowed"
                                   data-hyperion-rma-item-select
                                   aria-labelledby="${t}-col-select ${l}-name"
                                   aria-describedby=${c?r||u:`${l}-reason`}
                                   aria-invalid=${A?"true":u}
                                   ?disabled=${!c}
                                   .checked=${f}
                                   @change=${_=>this._toggleItem(d,_.target.checked)}>
                        </td>
                        <td>
                            <span id="${l}-name" class="font-medium${c?"":" text-muted"}">${o.name??""}</span>
                            ${c?u:h`<p id="${l}-reason" class="mt-1 text-xs text-secondary"
                                data-hyperion-rma-item-reason>${o.disabled_reason??""}</p>`}
                        </td>
                        <td class="font-mono text-xs">${o.sku??""}</td>
                        <td class="whitespace-nowrap">
                            <input type="number"
                                   name="items[${d}][qty_requested]"
                                   min="1"
                                   max=${b}
                                   value=${b}
                                   inputmode="numeric"
                                   class="w-20 px-2 py-1.5 ${s}"
                                   data-hyperion-rma-item-qty
                                   aria-labelledby="${t}-col-qty ${l}-name"
                                   aria-describedby="${l}-max"
                                   ?disabled=${!f}>
                            <span id="${l}-max" class="ms-1 text-xs text-muted">(${this._label("max")}: ${b})</span>
                        </td>
                        <td>
                            <select name="items[${d}][condition_id]"
                                    class="w-full min-w-[9rem] px-2 py-1.5 ${s}"
                                    data-hyperion-rma-item-condition
                                    aria-labelledby="${t}-col-condition ${l}-name"
                                    ?disabled=${!f}>
                                <option value="">${this._label("conditionPlaceholder")}</option>
                                ${i.map(_=>h`<option value=${String(_.value??"")}>${_.label??""}</option>`)}
                            </select>
                        </td>
                    </tr>`})}</tbody>
            </table>
        </div>`}_formKey(){var t;const e=(t=this._form)==null?void 0:t.querySelector('input[name="form_key"]');return e&&e.value||q()||E()}_onFileChange(){const e=this._fileInput;if(!e)return;const t=Array.from(e.files||[]);e.value="",this.addFiles(t)}addFiles(e){const t=this._config;if(!t.uploadUrl)return;const i=String(t.allowedExtensions??"").split(",").map(a=>a.trim().toLowerCase()).filter(Boolean),r=Math.max(1,Number(t.maxFileSize)||10)*1024*1024,s=Math.max(1,Number(t.maxFiles)||5);this._setFileAlert("");for(const a of e){if(this._files.length+this._pending.length>=s){this._setFileAlert(m(this._label("maxFiles"),s));return}const o=T(a.name);if(i.length&&!i.includes(o)){this._setFileAlert(m(this._label("typeNotAllowed"),o));return}if(a.size>r){this._setFileAlert(m(this._label("tooLarge"),a.name));return}this._upload(a)}}async _upload(e){const t=++this._uploadSeq;this._pending=[...this._pending,{key:t,name:e.name}];const i=new FormData;i.append("attachment",e),i.append("form_key",this._formKey());try{const s=await(await fetch(String(this._config.uploadUrl),{method:"POST",body:i,headers:{"X-Requested-With":"XMLHttpRequest",Accept:"application/json"},credentials:"same-origin"})).json();s&&s.success&&s.file&&typeof s.file.file=="string"?(this._files=[...this._files,s.file],this._announceFile("uploaded",s.file.name??e.name)):this._setFileAlert(s&&s.message?String(s.message):this._label("uploadFailed"))}catch{this._setFileAlert(this._label("uploadFailed"))}finally{this._pending=this._pending.filter(r=>r.key!==t)}}_announceFile(e,t){const i=this._label(e);i&&I(m(i,t))}async _removeFile(e){const t=this._files[e];this._files=this._files.filter((s,a)=>a!==e),this._setFileAlert(""),await this.updateComplete;const i=this.querySelectorAll("[data-hyperion-rma-file-remove]"),r=i[e]||i[e-1]||this._fileInput;r instanceof HTMLElement&&r.focus(),t&&this._announceFile("removed",t.name??"")}_filesTemplate(){return h`${this._pending.map(e=>h`<li class="mt-2 px-3 py-2 rounded-lg border border-subtle text-sm text-muted"
                data-hyperion-rma-file-pending>${m(this._label("uploading"),e.name)}</li>`)}${this._files.map((e,t)=>h`<li class="mt-2 flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-subtle text-sm"
                data-hyperion-rma-file-item>
                <span class="min-w-0 truncate text-secondary">${e.name??""} <span class="text-xs text-muted">(${O(e.size)})</span></span>
                <button type="button"
                        class="shrink-0 inline-flex items-center min-h-[2rem] px-2 rounded text-sm font-medium text-error-strong hover:underline
                               focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        data-hyperion-rma-file-remove
                        @click=${()=>this._removeFile(t)}>${this._label("remove")} <span class="sr-only">${e.name??""}</span></button>
            </li>`)}`}get _busy(){return this._pending.length>0||this._sending}_onSubmit(e){if(this._busy){e.preventDefault();return}if(this.mode==="comment"){e.preventDefault(),this._sendComment();return}const t=this._items;if(t&&!t.some(i=>i.is_eligible&&this._selected.has(String(i.order_item_id)))){e.preventDefault(),this._selectionError=!0,this._setAlert(this._label("selectItem"));const i=this.querySelector("[data-hyperion-rma-item-select]:not([disabled])");i==null||i.focus()}}async _sendComment(){const e=this._form;if(!e)return;this._sending=!0,this._setAlert("");let t;try{t=await(await fetch(e.action,{method:"POST",body:new FormData(e),headers:{"X-Requested-With":"XMLHttpRequest",Accept:"application/json"},credentials:"same-origin"})).json()}catch{t=null}if(this._sending=!1,t&&t.success){if(t.attachment_error){const i=e.querySelector('textarea[name="comment"]');i instanceof HTMLTextAreaElement&&(i.value=""),this._files=[],this._setFileAlert(String(t.attachment_error));return}this.reload();return}this._setAlert(t&&t.message?String(t.message):this._label("commentFailed"))}reload(){window.location.reload()}updated(e){super.updated(e);const t=this._part("items");t&&(e.has("_items")||e.has("_selected")||e.has("_selectionError"))&&y(this._itemsTemplate(),t);const i=this._part("files");if(i&&(e.has("_files")||e.has("_pending"))&&y(this._filesTemplate(),i),e.has("_files")){const s=this._part("attachments");s instanceof HTMLInputElement&&(s.value=JSON.stringify(this._files))}const r=this._part("submit");r&&(this._busy?(r.setAttribute("aria-disabled","true"),r.setAttribute("aria-busy","true")):(r.removeAttribute("aria-disabled"),r.removeAttribute("aria-busy")))}}g(v,"properties",{mode:{type:String},config:{type:String},labels:{type:String},_items:{state:!0},_selected:{state:!0},_selectionError:{state:!0},_files:{state:!0},_pending:{state:!0},_sending:{state:!0}});const x="hyperion-rma-form";var w;const j=((w=window.hyperion)==null?void 0:w.define)??((n,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([n,e]));var p,S;(S=(p=window.hyperion)==null?void 0:p.isClaimed)!=null&&S.call(p,x)||j(x,v);
//# sourceMappingURL=hyperion-rma-form.5e9k_1ER.js.map
