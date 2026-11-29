import{A as r,b as a}from"./lit-element.CJ7RUaGP.js";const p="#hyperion-notification";function w(e){return a`<input type="hidden" name="form_key" value=${e||""} />`}function k(){return a`<svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2" aria-hidden="true">
        <path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"/>
    </svg>`}const b="btn-icon inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface/90 text-secondary shadow-sm hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary md:h-9 md:w-9";function m(e,t="h-5 w-5",s={}){return a`<svg class=${t} aria-hidden="true" focusable="false" fill=${s.fill||r}><use href=${"#hi-"+e}></use></svg>`}function c(e,t,s,o,n={}){return a`<form action=${e} method="post" hx-post=${e} hx-target=${p}
                      hx-swap="outerHTML" hx-select=${p} hx-sync="this:drop" class=${n.class||"flex"}
                      hx-confirm=${n.confirm||r}>
        ${w(s)}
        ${Object.entries(t).map(([l,i])=>a`<input type="hidden" name=${l} value=${i} />`)}
        ${o}
    </form>`}function M(e,t){const s=t.labels||{},o=t.mode==="sidebar",n=t.mode==="list",l=t.showImage!==!1&&e.image?a`<a href=${e.url} class=${o?"block h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-raised":n?"block w-32 shrink-0 overflow-hidden bg-surface-raised":"block aspect-square overflow-hidden bg-surface-raised"} tabindex="-1" aria-hidden="true">
                <img src=${e.image} alt="" class="h-full w-full object-cover" loading="lazy" width="300" height="300" />
            </a>`:r,i=t.canCart&&e.saleable?e.buy_from_list?c(t.cartUrl,{product:e.id,qty:1},t.formKey,a`<button type="submit" data-hyperion-tile-cart data-hyperion-atc class="btn-primary w-full min-h-11 gap-2 px-3 py-2 text-sm leading-tight"><svg class="h-4 w-4 shrink-0" aria-hidden="true" focusable="false" data-hyperion-tile-cart-icon><use href="#hi-cart"></use></svg><span data-hyperion-atc-label>${s.cart||"Add to Cart"}</span><span data-hyperion-atc-busy aria-hidden="true">${s.adding||"Adding to cart..."}</span></button>`):a`<a href=${e.url} data-hyperion-tile-cart class="btn-secondary flex w-full min-h-11 items-center justify-center px-3 py-2 text-center text-sm leading-tight">${s.options||"Select Options"}</a>`:r,d=s.wishlist||"Add to Wish List",h=s.compare||"Add to Compare",u=t.wishlistEnabled?c(t.wishlistUrl,{product:e.id},t.formKey,a`<button type="submit" class=${b} aria-label=${d} title=${d}>${m("heart","h-5 w-5",{fill:"none"})}</button>`):r,f=t.compareEnabled?c(t.compareUrl,{product:e.id},t.formKey,a`<button type="submit" class=${b} aria-label=${h} title=${h}>${m("arrows-right-left")}</button>`,{class:"hidden md:flex"}):r,$=u!==r||f!==r?a`<div class=${o||n?"flex gap-2":"absolute end-1 top-1 flex gap-1"}>${u}${f}</div>`:r,g=i!==r||t.showMore?a`<div class="mt-auto flex flex-col gap-2 pt-1" data-hyperion-tile-actions>
            ${i}
            ${t.showMore?a`<a href=${e.url} class="btn-link text-xs font-medium">${s.more||"Learn More"}</a>`:r}
        </div>`:r,y=t.showName!==!1?a`<a href=${e.url} class=${"block text-sm font-medium leading-5 text-secondary transition-colors hover:text-primary line-clamp-2"+(o?"":" min-h-10")}>${e.name}</a>`:r,x=a`<div class=${o?"min-w-0 flex-1 space-y-1":"flex min-w-0 flex-1 flex-col gap-1 p-3"}>
        ${y}
        ${t.showPrice!==!1&&e.price_formatted?a`<div class="min-h-5 text-sm font-bold text-secondary">${e.price_formatted}</div>`:r}
        ${$}
        ${g}
    </div>`;return a`<article class=${o?"flex gap-3 py-3 border-b border-subtle last:border-b-0":"card group relative flex overflow-hidden transition-shadow duration-base hover:shadow-lg "+(n?"flex-row":"flex-col")}
                     data-hyperion-product-id=${e.id}>
        ${l}
        ${x}
    </article>`}export{k as cartIcon,w as formKeyInput,M as renderProductCard,c as toastForm};
//# sourceMappingURL=product-card.6af1dbeX.js.map
