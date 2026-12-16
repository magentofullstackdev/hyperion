import{i as M,b as h,A as c}from"./checkout-BzzkXEKR.js";import{n as m,a as _}from"./checkout-app-CPlDnKh4.js";var S=Object.defineProperty,u=(s,t,e,i)=>{for(var o=void 0,r=s.length-1,a;r>=0;r--)(a=s[r])&&(o=a(t,e,o)||o);return o&&S(t,e,o),o};const $="hc-delivery-date",q=14,F=4,N=/^(\d{4})-(\d{2})-(\d{2})$/;function b(s){if(typeof s!="string")return null;const t=N.exec(s);if(t===null)return null;const[e,i,o]=[Number(t[1]),Number(t[2]),Number(t[3])],r=new Date(Date.UTC(e,i-1,o));return r.getUTCFullYear()===e&&r.getUTCMonth()===i-1&&r.getUTCDate()===o?r:null}function g(s,t){const e=b(s);if(e===null)return s;const i={weekday:"long",day:"numeric",month:"long",timeZone:"UTC"};try{return new Intl.DateTimeFormat(String(t||"").replace("_","-")||void 0,i).format(e)}catch{return new Intl.DateTimeFormat(void 0,i).format(e)}}function O(s){return s===!0||s===1||s==="1"}function T(s){return Array.isArray(s)?s.filter(t=>typeof t=="string"):null}const k=new WeakMap;function f(s){if(s===null||typeof s!="object")return{required:!1,days:[],slots:[]};const t=k.get(s);if(t!==void 0)return t;const e=[],i=new Set;for(const a of Array.isArray(s.days)?s.days:[]){const l=a;l===null||typeof l!="object"||b(l.date)===null||i.has(l.date)||(i.add(l.date),e.push({date:l.date,methods:T(l.methods)}))}e.sort((a,l)=>a.date<l.date?-1:a.date>l.date?1:0);const o=[];for(const a of Array.isArray(s.slots)?s.slots:[]){const l=a;l===null||typeof l!="object"||typeof l.code!="string"||l.code===""||o.push({code:l.code,label:typeof l.label=="string"&&l.label!==""?l.label:l.code,weekdays:Array.isArray(l.weekdays)?l.weekdays.map(Number).filter(Number.isInteger):null,methods:T(l.methods)})}const r={required:O(s.required),days:e,slots:o};return k.set(s,r),r}function w(s,t){return s===null||t!==null&&s.includes(t)}function P(s,t){if(s.weekdays===null||s.weekdays.length===0)return!0;const e=b(t)?.getUTCDay()??-1;return s.weekdays.includes(e===0?7:e)||e===0&&s.weekdays.includes(0)}function C(s){const t=s?.information,e=t?.hyperion_delivery_date,i=t?.hyperion_delivery_slot;return{date:b(e)!==null?e:null,slot:typeof i=="string"&&i!==""?i:null}}let U=0;class d extends M{constructor(){super(...arguments),this.options={},this.method=null,this.value=null,this._date=null,this._slot=null,this._typed=null,this._showErrors=!1,this._placing=!1,this._status="",this._id=`hc-delivery-date-${++U}`,this._restored=!1,this._reported="",this._validity=null,this._unsubscribe=null}static{this.hyperionApi="1"}static{this.keepAcrossMethods=!0}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this._placing=this._snapshot()?.isPlacingOrder===!0;try{this._unsubscribe=this.context?.subscribe(t=>{this._placing=t.isPlacingOrder===!0})??null}catch{this._unsubscribe=null}this._restored||(this._restored=!0,this._restore(),this._fitToMethod()),this._reportValidity()}disconnectedCallback(){super.disconnectedCallback(),this._unsubscribe?.(),this._unsubscribe=null,this._validity=null}willUpdate(t){!this._restored||!this.hasUpdated||(t.has("value")&&this._choiceKey(C(this.value))!==this._reported?(this._restore(),this._fitToMethod(),this._reportValidity()):(t.has("method")||t.has("options"))&&(this._fitToMethod(),this._reportValidity()),this._status!==""&&this._problem()===null&&(this._status=""))}async validate(){this._showErrors=!0;const t=this._problem();return this._reportValidity(),t===null?!0:(await this.updateComplete,this.querySelector(`[id="${this._id}-input"]`)?.focus(),!1)}_snapshot(){try{return this.context?.snapshot()??null}catch{return null}}_t(t){return this.context?this.context.t(t):t}_methodCode(){return this.method?`${this.method.carrier_code}_${this.method.method_code}`:null}_days(){const t=this._methodCode();return f(this.options).days.filter(e=>w(e.methods,t))}_slotsFor(t){if(t===null)return[];const e=this._methodCode();return f(this.options).slots.filter(i=>w(i.methods,e)&&P(i,t))}_choiceKey(t){return JSON.stringify(t.date===null?[]:[t.date,t.slot])}_restore(){const t=C(this.value);this._date=t.date,this._slot=t.date===null?null:t.slot,this._typed=null,this._reported=this._choiceKey(t)}_fitToMethod(){let t=!1;this._date!==null&&!this._days().some(e=>e.date===this._date)&&(this._date=null,this._slot=null,t=!0,this.hasUpdated&&(this._showErrors=!0,this._announce(this._problem()))),this._slot!==null&&!this._slotsFor(this._date).some(e=>e.code===this._slot)&&(this._slot=null,t=!0),t&&this._report()}_announce(t){if(t===null||t!==this._status){this._status=t??"";return}this._status="",this.updateComplete.then(()=>{this._status=t})}_problem(){return this._days().length===0?null:this._typed!==null?this._t("This day is not available."):this._date===null&&f(this.options).required?this._t("Choose a delivery date."):null}_emit(t,e){this.dispatchEvent(new CustomEvent(t,{detail:e,bubbles:!0,composed:!0}))}_reportValidity(){const t=this._problem(),e=t===null?"valid":`invalid:${t}`;e!==this._validity&&(this._validity=e,t===null?this._emit("hyperion-shipping:valid",{}):this._emit("hyperion-shipping:invalid",{message:t}))}_report(){const t={date:this._date,slot:this._date===null?null:this._slot},e=this._choiceKey(t);if(e===this._reported)return;if(this._reported=e,this._validity=null,t.date===null){this._emit("hyperion-shipping:data",{information:{}});return}const i=this._slotsFor(t.date).find(r=>r.code===t.slot),o=g(t.date,this._snapshot()?.locale??"");this._emit("hyperion-shipping:data",{information:{hyperion_delivery_date:t.date,hyperion_delivery_slot:t.slot},summary:{label:this._t("Delivery date"),lines:[i?`${o}, ${i.label}`:o]}})}_choose(t,e=null){this._status="",this._date=t,this._typed=e,this._slotsFor(t).some(i=>i.code===this._slot)||(this._slot=null),this._report(),this._reportValidity()}_onDay(t){const e=t.currentTarget.value;this._choose(e===""?null:e)}_onTyped(t){const e=t.currentTarget.value;e===""?this._choose(null):this._days().some(i=>i.date===e)?this._choose(e):this._choose(null,e)}_onSlot(t){const e=t.currentTarget;e instanceof HTMLInputElement&&!e.checked||(this._slot=e.value===""?null:e.value,this._report(),this._reportValidity())}_radio(t,e,i,o,r){return h`
            <label class="flex min-h-6 cursor-pointer items-center gap-2 text-sm text-brand">
                <input type="radio" name=${t} .value=${e} .checked=${o}
                       class="h-4 w-4 shrink-0 text-accent focus:ring-2 focus:ring-accent"
                       ?disabled=${this._placing}
                       @change=${r} />
                <span>${i}</span>
            </label>
        `}_option(t,e,i){return h`<option value=${t} .selected=${i}>${e}</option>`}render(){const t=this._days();return h`
            <p class="sr-only" role="status" data-delivery-date-status>${this._status}</p>
            ${t.length===0?c:this._renderPicker(t)}
        `}_renderPicker(t){const e=f(this.options).required,i=this._snapshot()?.locale??"",o=this._problem(),r=o!==null&&(this._showErrors||this._typed!==null)?o:null,a=`${this._id}-error`,l=r!==null?a:null,p=this._slotsFor(this._date),D=r!==null?h`<p id=${a} class="hc-error" data-delivery-date-error>${r}</p>`:c,v=`${this._id}-input`,A=t.length<=q?h`
                <select id=${v} class="hc-select"
                        ?disabled=${this._placing}
                        aria-required=${e?"true":"false"}
                        aria-invalid=${r!==null?"true":"false"}
                        aria-describedby=${l??c}
                        @change=${n=>this._onDay(n)}>
                    ${this._option("",this._t(e?"Please select":"No preference"),this._date===null)}
                    ${t.map(n=>this._option(n.date,g(n.date,i),this._date===n.date))}
                </select>
            `:h`
                <input id=${v} type="date" class="hc-input"
                       min=${t[0]?.date??c} max=${t[t.length-1]?.date??c}
                       .value=${this._typed??this._date??""}
                       ?disabled=${this._placing}
                       aria-required=${e?"true":"false"}
                       aria-invalid=${r!==null?"true":"false"}
                       aria-describedby=${l??c}
                       @change=${n=>this._onTyped(n)} />
            `,I=h`
            <div class="hc-field" data-delivery-date-days>
                <label class="hc-label" for=${v}>${this._t("Choose a delivery day")}</label>
                ${A}
                ${D}
            </div>
        `,y=`${this._id}-slot`,E=p.length===0?c:p.length<=F?h`
                    <fieldset class="hc-field" data-delivery-date-slots>
                        <legend class="hc-label">${this._t("Time slot")}</legend>
                        <div class="mt-1.5 space-y-1">
                            ${this._radio(y,"",this._t("No preference"),this._slot===null,n=>this._onSlot(n))}
                            ${p.map(n=>this._radio(y,n.code,n.label,this._slot===n.code,x=>this._onSlot(x)))}
                        </div>
                    </fieldset>
                `:h`
                    <div class="hc-field" data-delivery-date-slots>
                        <label class="hc-label" for=${y}>${this._t("Time slot")}</label>
                        <select id=${y} class="hc-select"
                                ?disabled=${this._placing}
                                @change=${n=>this._onSlot(n)}>
                            ${this._option("",this._t("No preference"),this._slot===null)}
                            ${p.map(n=>this._option(n.code,n.label,this._slot===n.code))}
                        </select>
                    </div>
                `;return h`
            <div class="space-y-3" data-delivery-date>
                ${I}
                ${E}
            </div>
        `}}u([m({attribute:!1})],d.prototype,"context");u([m({attribute:!1})],d.prototype,"options");u([m({attribute:!1})],d.prototype,"method");u([m({attribute:!1})],d.prototype,"value");u([_()],d.prototype,"_date");u([_()],d.prototype,"_slot");u([_()],d.prototype,"_typed");u([_()],d.prototype,"_showErrors");u([_()],d.prototype,"_placing");u([_()],d.prototype,"_status");customElements.get($)||customElements.define($,d);export{q as DAY_LIST_LIMIT,$ as DELIVERY_DATE_TAG,d as DeliveryDateKit,F as SLOT_RADIO_LIMIT,b as civilDate,g as formatCivilDate};
//# sourceMappingURL=delivery-date-Bd80a2R2.js.map
