import{b as a,A as s}from"./entry.BL9gg9Ic.js";const m="#hyperion-notification";function v(e){return a`<input type="hidden" name="form_key" value=${e||""} />`}function M(){return a`<svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2" aria-hidden="true">
        <path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"/>
    </svg>`}const $="btn-icon inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface/90 text-secondary shadow-sm hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary md:h-9 md:w-9";function y(e,t="h-5 w-5",r={}){return a`<svg class=${t} aria-hidden="true" focusable="false" fill=${r.fill||s}><use href=${"#hi-"+e}></use></svg>`}function c(e,t,r,n,o={}){return a`<form action=${e} method="post" hx-post=${e} hx-target=${m}
                      hx-swap="outerHTML" hx-select=${m} hx-sync="this:drop" class=${o.class||"flex"}
                      hx-confirm=${o.confirm||s}>
        ${v(r)}
        ${Object.entries(t).map(([l,i])=>a`<input type="hidden" name=${l} value=${i} />`)}
        ${n}
    </form>`}function A(e,t){const r=t.labels||{},n=t.mode==="sidebar",o=t.mode==="list",l=t.showImage!==!1&&e.image?a`<a href=${e.url} class=${n?"block h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-raised":o?"block w-32 shrink-0 overflow-hidden bg-surface-raised":"block aspect-square overflow-hidden bg-surface-raised"} tabindex="-1" aria-hidden="true">
                <img src=${e.image} alt="" class="h-full w-full object-cover" loading="lazy" width="300" height="300" />
            </a>`:s,i=t.canCart&&e.saleable?e.buy_from_list?c(t.cartUrl,{product:e.id,qty:1},t.formKey,a`<button type="submit" data-hyperion-tile-cart data-hyperion-atc class="btn-primary w-full min-h-11 gap-2 px-3 py-2 text-sm leading-tight"><svg class="h-4 w-4 shrink-0" aria-hidden="true" focusable="false" data-hyperion-tile-cart-icon><use href="#hi-cart"></use></svg><span data-hyperion-atc-label>${r.cart||"Add to Cart"}</span><span data-hyperion-atc-busy aria-hidden="true">${r.adding||"Adding to cart..."}</span></button>`):a`<a href=${e.url} data-hyperion-tile-cart class="btn-secondary flex w-full min-h-11 items-center justify-center px-3 py-2 text-center text-sm leading-tight">${r.options||"Select Options"}</a>`:s,d=r.wishlist||"Add to Wish List",h=r.compare||"Add to Compare",u=t.wishlistEnabled?c(t.wishlistUrl,{product:e.id},t.formKey,a`<button type="submit" class=${$} aria-label=${d} title=${d}>${y("heart","h-5 w-5",{fill:"none"})}</button>`):s,f=t.compareEnabled?c(t.compareUrl,{product:e.id},t.formKey,a`<button type="submit" class=${$} aria-label=${h} title=${h}>${y("arrows-right-left")}</button>`,{class:"hidden md:flex"}):s,p=u!==s||f!==s?a`<div class=${n||o?"flex gap-2":"absolute end-1 top-1 flex gap-1"}>${u}${f}</div>`:s,g=i!==s||t.showMore?a`<div class="mt-auto flex flex-col gap-2 pt-1" data-hyperion-tile-actions>
            ${i}
            ${t.showMore?a`<a href=${e.url} class="btn-link text-xs font-medium">${r.more||"Learn More"} <span class="sr-only">${e.name}</span></a>`:s}
        </div>`:s,x=t.showName!==!1?a`<a href=${e.url} class=${"block text-sm font-medium leading-5 text-secondary transition-colors hover:text-primary line-clamp-2"+(n?"":" min-h-10")}>${e.name}</a>`:s,b=n||o,w=a`<div class=${n?"min-w-0 flex-1 space-y-1":"flex min-w-0 flex-1 flex-col gap-1 p-3"}>
        ${x}
        ${t.showPrice!==!1&&e.price_formatted?a`<div class="min-h-5 text-sm font-bold text-secondary">${e.price_formatted}</div>`:s}
        ${b?p:s}
        ${g}
    </div>`;return a`<article class=${n?"flex gap-3 py-3 border-b border-subtle last:border-b-0":"card group relative flex overflow-hidden transition-shadow duration-base hover:shadow-lg "+(o?"flex-row":"flex-col")}
                     data-hyperion-product-id=${e.id}>
        ${l}
        ${b?s:p}
        ${w}
    </article>`}export{M as cartIcon,v as formKeyInput,A as renderProductCard,c as toastForm};
//# sourceMappingURL=product-card.wprnLbLm.js.map
