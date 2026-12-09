import{p as q,a$ as A,A as d,a8 as h,g as C,t as u,b as c,z as F}from"./checkout-BSVeaY8l.js";import{d as v}from"./checkout-app-CNuy0xl6.js";const O=new Set(["text","tel","email","date","select","checkbox"]),S=/^[a-z][a-z0-9_]*$/;let b=null,p=[];function m(){const t=q()?.hyperion?.addressFields;return t===b||(b=t,p=(Array.isArray(t)?t:[]).filter(e=>e!==null&&typeof e=="object"&&typeof e.code=="string"&&S.test(e.code)&&O.has(e.type)&&(e.target==="custom_attributes"||e.target==="extension_attributes")&&Array.isArray(e.forms)).map((e,r)=>({field:{...e,label:typeof e.label=="string"&&e.label!==""?e.label:e.code,options:Array.isArray(e.options)?e.options:[],countries:Array.isArray(e.countries)?e.countries:[]},index:r})).sort((e,r)=>(Number(e.field.sortOrder)||0)-(Number(r.field.sortOrder)||0)||e.index-r.index).map(({field:e})=>e)),p}function $(t,e){const r=e??"";return m().filter(n=>n.forms.some(i=>t.includes(i))&&(n.countries.length===0||n.countries.includes(r)))}function y(){try{return C()}catch{return null}}function D(t){return t!==null&&!t.isVirtual.get()&&h(t)}function g(t){return t==="billing"?["billing"]:D(y())?["shipping","billing"]:["shipping"]}function P(t,e){if(e!==void 0)return g(e);const r=y();return r===null?["shipping","billing"]:t===r.billingAddress.get()&&(r.isVirtual.get()||!h(r))?["billing"]:g("shipping")}function l(t,e){return e.target==="extension_attributes"?t.extension_attributes?.[e.code]:t.custom_attributes?.find(r=>r?.attribute_code===e.code)?.value}function x(t,e,r){if(e.target==="extension_attributes")return{...t,extension_attributes:{...t.extension_attributes??{},[e.code]:r}};const n=typeof r=="boolean"?r?"1":"0":r,i=(t.custom_attributes??[]).filter(o=>o?.attribute_code!==e.code);return i.push({attribute_code:e.code,value:n}),{...t,custom_attributes:i}}function _(t){return t===!0||t===1||t==="1"||t==="true"}function f(t){return typeof t=="string"?t:typeof t=="number"?String(t):Array.isArray(t)?t.map(String).join(","):""}function k(t,e){if(t.type==="checkbox")return t.required&&!_(e)?"required":null;const r=f(e).trim();return r===""?t.required?"required":null:typeof t.maxLength=="number"&&t.maxLength>0&&r.length>t.maxLength?"length":typeof t.pattern=="string"&&t.pattern!==""&&!A(t.pattern,r)||t.type==="select"&&t.options.length>0&&!t.options.some(n=>n.value===r)?"format":null}function w(t,e){return m().length===0?[]:$(P(t,e),t.country_id).filter(r=>k(r,l(t,r))!==null).map(r=>r.code)}function H(t,e){return t==="required"?u("Hyperion_Checkout::validation_required"):t==="length"?u("Hyperion_Checkout::validation_field_length",{max:String(e.maxLength??"")}):t==="format"?u("Hyperion_Checkout::validation_field_format"):""}function L(t,e,r){const n=v(t.idPrefix,e.code),i=r||e.hint||"",o=`${n}-msg`;return c`
        <div class="hc-field" data-address-field=${e.code}>
            <label for=${n} class="inline-flex items-center gap-2 cursor-pointer select-none">
                <input id=${n}
                       type="checkbox"
                       name=${e.code}
                       class="h-4 w-4 rounded border-field text-accent focus:ring-2 focus:ring-accent"
                       .checked=${_(l(t.address,e))}
                       aria-required=${e.required?"true":"false"}
                       aria-invalid=${r?"true":"false"}
                       aria-describedby=${i?o:d}
                       @change=${a=>{t.touch(e.code),t.change(x(t.address,e,a.target.checked))}} />
                <span class="text-sm text-brand">
                    ${e.label}
                    ${e.required?c`<span aria-hidden="true" class="text-danger">*</span>`:d}
                </span>
            </label>
            <p id=${o} class="hc-field-message ${r?"text-danger":"text-muted"}">${i}</p>
        </div>
    `}function V(t,e){const r=t.isTouched(e.code)?k(e,l(t.address,e)):null,n=H(r,e);if(e.type==="checkbox")return L(t,e,n);const i=s=>{e.type==="select"&&t.touch(e.code),t.change(x(t.address,e,s.detail.value))},o=()=>t.touch(e.code),a=f(l(t.address,e));return e.type==="select"?c`
            <hc-select-input
                data-address-field=${e.code}
                label=${e.label}
                name=${e.code}
                id-prefix=${t.idPrefix}
                autocomplete=${e.autocomplete??""}
                placeholder=${u("Hyperion_Checkout::name_option_placeholder")}
                .options=${e.options.map(s=>({value:s.value,label:s.label}))}
                .value=${a}
                .required=${e.required}
                .error=${n}
                @value-change=${i}
                @value-blur=${o}
            ></hc-select-input>
        `:c`
        <hc-text-input
            data-address-field=${e.code}
            label=${e.label}
            name=${e.code}
            type=${e.type}
            id-prefix=${t.idPrefix}
            autocomplete=${e.autocomplete??""}
            inputmode=${e.type==="tel"?"tel":e.type==="email"?"email":""}
            .noSpellcheck=${!0}
            .value=${a}
            .required=${e.required}
            .error=${n}
            .hint=${e.hint??""}
            @value-change=${i}
            @value-blur=${o}
        ></hc-text-input>
    `}function z(t){const e=$(g(t.mode),t.address.country_id).filter(r=>t.orderOnly!==!0||r.target==="extension_attributes");return e.length===0?d:e.map(r=>V(t,r))}function I(t){const e=m().find(r=>r.code===t);return e===void 0?null:{label:e.label,orderOnly:e.target==="extension_attributes"}}F.set({missing:w,render:z,describe:I});export{m as declaredFields,l as declaredValue,I as describeDeclaredField,k as fieldProblem,$ as fieldsFor,g as formsOfMode,w as missingDeclaredFields,z as renderDeclaredFields,x as withDeclaredValue};
//# sourceMappingURL=address-fields-BL7H6nn2.js.map
