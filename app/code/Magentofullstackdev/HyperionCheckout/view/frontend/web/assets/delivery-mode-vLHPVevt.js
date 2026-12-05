import{i as y,g as d,T as h,V as _,t as r,b as l,A as g,M as f,w as k,K as v}from"./checkout-B07nDUuo.js";import{e as b,f as p,r as x}from"./checkout-app-B6VBqqpO.js";var C=Object.defineProperty,$=(o,t,e,i)=>{for(var s=void 0,n=o.length-1,c;n>=0;n--)(c=o[n])&&(s=c(t,e,s)||s);return s&&C(t,e,s),s};const P='hyperion-express-slot[placement="checkout-top"]',a="data-hyperion-hidden-for-pickup";function u(o){const t=typeof o=="number"?o:parseFloat(String(o??""));return Number.isFinite(t)?t:0}function A(o){if(o===null||typeof o!="object"||Array.isArray(o))return null;const t=o,e=k(),i=v(),s=u(t.price_incl_tax??t.amount),n=u(t.price_excl_tax??t.amount);if(e.isDisplayShippingBothPrices&&s!==n)return r("Hyperion_Checkout::shipping_price_both",{excl:p(n,i),incl:p(s,i)});const c=e.isDisplayShippingPriceExclTax?n:s;return c===0?r("Hyperion_Checkout::shipping_free"):p(c,i)}class m extends b(y){constructor(){super(...arguments),this._status=""}createRenderRoot(){return this}render(){const t=d(),e=t.deliveryMode.get(),i=t.isPlacingOrder.get(),s=A(h()?.options?.rate),n=_()===null&&e!=="pickup";return l`
            <fieldset class="m-0 mb-4 min-w-0 border-0 p-0" data-delivery-mode>
                <legend class="sr-only">${r("Hyperion_Checkout::delivery_mode_legend")}</legend>
                <div class="grid grid-cols-2 gap-2">
                    ${this._segment("ship",e==="ship",i,r("Hyperion_Checkout::delivery_mode_ship"),null)}
                    ${this._segment("pickup",e==="pickup",i||n,r("Hyperion_Checkout::delivery_mode_pickup"),s)}
                </div>
                <p class="sr-only" role="status" data-delivery-mode-status>${this._status}</p>
            </fieldset>
        `}updated(){const t=d().deliveryMode.get()==="pickup";for(const e of document.querySelectorAll(P))t&&e.style.display!=="none"?(e.style.display="none",e.setAttribute(a,"")):!t&&e.hasAttribute(a)&&(e.removeAttribute(a),e.style.display="")}_segment(t,e,i,s,n){return l`
            <label class="flex min-h-14 min-w-0 items-center gap-2 rounded-control border px-3 py-2 ${e?"border-accent bg-accent/5":"border-subtle bg-surface hover:border-accent"} ${i?"cursor-default":"cursor-pointer"}"
                   data-delivery-mode-option=${t}>
                <input type="radio"
                       name="delivery_mode"
                       value=${t}
                       class="h-4 w-4 shrink-0 text-accent focus:ring-2 focus:ring-accent"
                       .checked=${e}
                       ?disabled=${i}
                       @change=${this._onChange} />
                <span class="flex min-w-0 flex-col">
                    <span class="text-sm font-medium leading-5 text-heading">${s}</span>
                    ${n===null?g:l`<span class="truncate text-xs leading-4 text-heading" data-delivery-mode-price>${n}</span>`}
                </span>
            </label>
        `}_onChange(t){const e=t.target;if(!e.checked)return;const i=e.value==="pickup"?"pickup":"ship";this._status=i==="pickup"?r("Hyperion_Checkout::delivery_mode_pickup_selected"):"",f().setDeliveryMode(i)}}$([x()],m.prototype,"_status");customElements.get("delivery-mode")||customElements.define("delivery-mode",m);export{m as DeliveryModeControl,A as pickupPriceLabel};
//# sourceMappingURL=delivery-mode-vLHPVevt.js.map
