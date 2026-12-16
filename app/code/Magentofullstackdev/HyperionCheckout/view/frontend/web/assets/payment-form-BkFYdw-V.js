import{i as c,b0 as p,A as m,b as o}from"./checkout-BzzkXEKR.js";import{a as l}from"./checkout-app-CPlDnKh4.js";var d=Object.defineProperty,h=(a,e,t,s)=>{for(var r=void 0,n=a.length-1,i;n>=0;n--)(i=a[n])&&(r=i(e,t,r)||r);return r&&d(e,t,r),r};function _(a){const e=a.fields;return Array.isArray(e)?e.filter(t=>!!t&&typeof t.name=="string"&&t.name!==""):[]}class u extends c{constructor(){super(...arguments),this.options={},this.config={},this.token=null,this._values={},this._touched=new Set}static{this.hyperionApi="1"}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.dispatchEvent(new CustomEvent("hyperion-payment:ready",{bubbles:!0,composed:!0,detail:{}})),this._reported=void 0,this._report()}_fields(){return _(this.options)}_errorOf(e){const t=(this._values[e.name]??"").trim();return t===""?e.required?e.target==="po_number"?this.context.t("Enter the purchase order number."):this.context.t("This is a required field."):"":e.pattern&&!p(e.pattern,t)?this.context.t("Enter a valid {label}.",{label:e.label}):""}_firstError(){for(const e of this._fields()){const t=this._errorOf(e);if(t!=="")return t}return null}_report(){const e=this._firstError();e!==this._reported&&(this._reported=e,this.dispatchEvent(e===null?new CustomEvent("hyperion-payment:valid",{bubbles:!0,composed:!0,detail:{}}):new CustomEvent("hyperion-payment:invalid",{bubbles:!0,composed:!0,detail:{message:e}})))}render(){const e=this._fields();return e.length===0?m:o`
            <div class="space-y-3" data-payment-form>
                ${e.map(t=>this._renderField(t))}
            </div>
        `}_renderField(e){const t=this._values[e.name]??"",s=typeof e.hint=="string"?e.hint.trim():"",r=this._touched.has(e.name)?this._errorOf(e):"",n=r!==""&&s!==""?`${r} ${s}`:r;return e.type==="select"?o`<hc-select-input
                label=${e.label}
                name=${e.name}
                .value=${t}
                .options=${e.options.map(i=>({value:i.value,label:i.label}))}
                .required=${e.required}
                .hint=${s}
                .error=${n}
                @value-change=${this._onChange}
                @value-blur=${this._onBlur}
            ></hc-select-input>`:o`<hc-text-input
            label=${e.label}
            name=${e.name}
            type=${e.type==="tel"||e.type==="date"?e.type:"text"}
            .value=${t}
            .required=${e.required}
            .hint=${s}
            .error=${n}
            @value-change=${this._onChange}
            @value-blur=${this._onBlur}
        ></hc-text-input>`}_onChange(e){e.stopPropagation(),this._values={...this._values,[e.detail.name]:String(e.detail.value??"")},this._report()}_onBlur(e){const t=e.detail?.name??e.target?.name??"";t!==""&&(this._touched=new Set([...this._touched,t]))}async validate(){return this._touched=new Set(this._fields().map(t=>t.name)),this._report(),await this.updateComplete,this.querySelector('[aria-invalid="true"]')?.focus(),this._firstError()===null}getPaymentData(){const e=this._firstError();if(e!==null)throw new Error(e);let t;const s={};for(const r of this._fields()){const n=(this._values[r.name]??"").trim();r.target==="po_number"?t=n:n!==""&&(s[r.name]=n)}return{...t!==void 0?{po_number:t}:{},...Object.keys(s).length>0?{additional_data:s}:{}}}}h([l()],u.prototype,"_values");h([l()],u.prototype,"_touched");customElements.get("hc-payment-form")||customElements.define("hc-payment-form",u);export{u as PaymentForm};
//# sourceMappingURL=payment-form-BkFYdw-V.js.map
