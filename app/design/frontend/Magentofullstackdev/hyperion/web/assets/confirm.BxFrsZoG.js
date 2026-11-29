var d=Object.defineProperty;var m=(r,s,e)=>s in r?d(r,s,{enumerable:!0,configurable:!0,writable:!0,value:e}):r[s]=e;var o=(r,s,e)=>m(r,typeof s!="symbol"?s+"":s,e);import{i as h,b}from"./lit-element.CJ7RUaGP.js";const c="hyperion-confirm",l=class l extends h{constructor(){super();o(this,"_onCancel",e=>{var t;(t=e==null?void 0:e.preventDefault)==null||t.call(e),this._settle(!1)});o(this,"_onBackdropClick",e=>{e.target===e.currentTarget&&this._settle(!1)});this.confirmLabel="OK",this.cancelLabel="Cancel",this._message="",this._label="",this._resolve=null}createRenderRoot(){return this}static instance(){let e=document.querySelector(c);return e||(e=document.createElement(c),document.body.appendChild(e)),e}static ask(e,t){return l.instance().ask(e,t)}ask(e,t={}){return this._resolve&&this._settle(!1),this._message=e,this._label=t.confirmLabel||"",new Promise(i=>{this._resolve=i,this.updateComplete.then(()=>{var n;const a=this.querySelector("dialog");if(!a){this._settle(!1);return}a.open||a.showModal(),(n=a.querySelector("[data-hyperion-confirm-cancel]"))==null||n.focus()})})}_settle(e){const t=this._resolve;this._resolve=null;const i=this.querySelector("dialog");i&&i.open&&i.close(),t&&t(e)}render(){return b`
            <dialog class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-subtle
                           bg-surface p-0 text-secondary shadow-xl backdrop:bg-black/50"
                    aria-labelledby="hyperion-confirm-message"
                    @cancel=${this._onCancel}
                    @click=${this._onBackdropClick}>
                <div class="p-6">
                    <p id="hyperion-confirm-message" class="text-base font-medium">${this._message}</p>
                    <div class="mt-6 flex justify-end gap-3">
                        <button type="button"
                                data-hyperion-confirm-cancel
                                class="inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium
                                       bg-surface border border-subtle text-secondary
                                       hover:border-primary hover:text-primary transition-colors
                                       focus:outline-none focus:ring-2 focus:ring-primary"
                                @click=${()=>this._settle(!1)}>
                            ${this.cancelLabel}
                        </button>
                        <button type="button"
                                data-hyperion-confirm-ok
                                class="inline-flex items-center px-4 py-2 rounded-lg text-sm font-bold
                                       uppercase tracking-wider bg-primary text-on-primary shadow-sm
                                       hover:bg-primary-hover hover:shadow-md transition-all
                                       focus:outline-none focus:ring-2 focus:ring-primary"
                                @click=${()=>this._settle(!0)}>
                            ${this._label||this.confirmLabel}
                        </button>
                    </div>
                </div>
            </dialog>
        `}};o(l,"properties",{confirmLabel:{type:String,attribute:"confirm-label"},cancelLabel:{type:String,attribute:"cancel-label"},_message:{state:!0},_label:{state:!0}});let u=l;export{u as H};
//# sourceMappingURL=confirm.BxFrsZoG.js.map
