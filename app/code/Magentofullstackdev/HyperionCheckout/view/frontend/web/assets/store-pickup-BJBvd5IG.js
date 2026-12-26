import{bq as q,aS as F,i as V,A as h,b as c}from"./checkout-noya_W3d.js";import{c as j,j as D,n as v,a as u}from"./checkout-app-CobJcZIi.js";import{f as H,h as Q}from"./point-map-D0accwqt.js";import"./context-C-QbALbh.js";import"./load-script-DNHf_Ah2.js";function U(i,t,e){return{firstname:e==="store"?i.name:t.firstname,lastname:e==="store"?"Store":t.lastname,telephone:t.telephone||i.phone||"",street:[i.street],city:i.city,postcode:i.postcode,country_id:i.country_id,region_id:i.region_id??void 0,region:i.region??void 0,save_in_address_book:!1}}function O(i,t,e){const s=U(i,t,e);return q(F(s))}function B(i,t){return O(i,{firstname:"",lastname:"",telephone:""},t).includes("telephone")}function z(i){const t=i.street.split(/\r\n|\r|\n/).map(e=>e.trim()).filter(e=>e!=="").join(", ");return[i.name.trim(),t,`${i.postcode} ${i.city}`.trim()].filter(e=>e!=="")}var G=Object.defineProperty,d=(i,t,e,s)=>{for(var n=void 0,o=i.length-1,r;o>=0;o--)(r=i[o])&&(n=r(t,e,n)||n);return n&&G(t,e,n),n};const E="hc-store-pickup",J="inventory/in-store-pickup/pickup-locations/",W=3,Y=350,P=50,Z=20,w="Choose a store to collect your order.",X="Tell us who collects the order.",tt="The store can no longer fulfill the order.",et="We could not load the stores. Try again.",st="This is a required field.",it="In-store pickup is not available, the address requires a field that cannot be entered here: {fields}.",nt=["firstname","lastname","telephone"],ot={prefix:"Name Prefix",middlename:"Middle Name/Initial",suffix:"Name Suffix",company:"Company",country_id:"Country",street:"Street Address",postcode:"Zip/Postal Code",city:"City",region:"State/Province",telephone:"Phone Number",fax:"Fax"};function p(i){return i!==null&&typeof i=="object"&&!Array.isArray(i)}function m(i){return typeof i=="string"?i:typeof i=="number"&&Number.isFinite(i)?String(i):""}function f(i){const t=m(i).trim();return t===""?null:t}function y(i){const t=typeof i=="string"&&i.trim()!==""?Number(i):i;return typeof t=="number"&&Number.isFinite(t)?t:null}function rt(i,t,e){const s=y(i);return s===null||s<1?t:Math.min(e,Math.floor(s))}function S(i){const t=p(i)?i:{},e=p(t.map)?t.map:null,s=e===null?null:f(e.moduleUrl),n=(Array.isArray(t.skus)?t.skus:[]).filter(p).map(o=>({sku:m(o.sku),qty:y(o.qty)??1})).filter(o=>o.sku!==""&&o.qty>0);return{websiteCode:f(t.websiteCode)??"base",delimiter:typeof t.delimiter=="string"&&t.delimiter!==""?t.delimiter:":",searchRadiusKm:y(t.searchRadiusKm)??200,searchLimit:rt(t.searchLimit,20,P),defaultCountryId:f(t.defaultCountryId)??"",nameOnAddress:t.nameOnAddress==="store"?"store":"collector",showAvailability:t.showAvailability!==!1,distanceUnit:t.distanceUnit==="mi"?"mi":"km",directionsUrl:f(t.directionsUrl),map:s===null||e===null?null:{adapter:m(e.adapter),moduleUrl:s,options:p(e.options)?e.options:{}},skus:n}}const I=new WeakMap;function K(i){if(!p(i))return null;const t=f(i.pickup_location_code),e=f(i.name);if(t===null||e===null)return null;const s=p(i.extension_attributes)?i.extension_attributes:{},n=s.hyperion_availability,o={hyperion_distance_km:y(s.hyperion_distance_km),hyperion_availability:n==="all"||n==="partial"||n==="none"?n:null,hyperion_unavailable_skus:Array.isArray(s.hyperion_unavailable_skus)?s.hyperion_unavailable_skus.map(m).filter(l=>l!==""):null},r={pickup_location_code:t,name:e,email:f(i.email),fax:f(i.fax),contact_name:f(i.contact_name),description:typeof i.description=="string"&&i.description.trim()!==""?i.description:null,latitude:y(i.latitude),longitude:y(i.longitude),country_id:m(i.country_id),region_id:y(i.region_id),region:f(i.region),city:m(i.city),street:m(i.street),postcode:m(i.postcode),phone:f(i.phone),extension_attributes:o};return I.set(r,i),r}function at(i){const t=p(i)?i:{},e=new Set,s=[];for(const n of Array.isArray(t.items)?t.items:[]){const o=K(n);o===null||e.has(o.pickup_location_code)||(e.add(o.pickup_location_code),s.push(o))}return{items:s,total:Math.max(y(t.total_count)??s.length,s.length)}}function R(i){const t=p(i)?i:{};return{firstname:m(t.firstname),lastname:m(t.lastname),telephone:m(t.telephone)}}function L(i){const t=p(i)?i.state:void 0;return p(t)?K(t.location):null}function C(i,t=null){return{id:i.pickup_location_code,name:i.name,address:{street:[i.street],city:i.city,postcode:i.postcode,country_id:i.country_id,region:i.region??null,region_id:i.region_id??null},lat:i.latitude??null,lng:i.longitude??null,distanceM:t===null?null:Math.round(t*1e3),available:!0,phone:i.phone??null}}function lt(i){return i.map(t=>`${t.sku}:${t.qty}`).sort().join(",")}function ct(i,t){if(t.aborted)return!0;const e=typeof i=="object"?i:null;return e?.kind==="aborted"||e?.name==="AbortError"}const b=new Map,k=new Set;let A=null;function dt(i){A!==i&&(b.clear(),k.clear(),A=i)}function T(i,t){for(b.delete(i),b.set(i,t);b.size>Z;){const e=b.keys().next().value;if(e===void 0)break;b.delete(e)}}function yt(){b.clear(),k.clear(),A=null}let ht=0;const ut={firstname:"",lastname:"",telephone:""};class a extends V{constructor(){super(...arguments),this.options={},this.method=null,this.value=null,this._selected=null,this._editing=!1,this._candidate=null,this._contact=ut,this._showErrors=!1,this._rows=[],this._list="idle",this._statusText="",this._statusError=!1,this._searchError="",this._term="",this._filtered=!0,this._locked=!1,this._restored=!1,this._id=`hc-store-pickup-${++ht}`,this._settings=S(null),this._started=!1,this._country="",this._validity=null,this._reportedKey=null,this._unsubscribe=null,this._abort=null,this._seq=0,this._lastQuery=null,this._focusAfterRender=null}static{this.hyperionApi="1"}createRenderRoot(){return this}connectedCallback(){if(super.connectedCallback(),this.classList.add("hc-host"),this._settings=S(this.options),this._subscribe(),this._started){this._validity=null,queueMicrotask(()=>{this.isConnected&&(this._selected!==null&&!this._shipsToSelected()?this._report():this._emitValidity(),this._selected===null&&this._list==="idle"&&this._rows.length===0&&this._lastQuery!==null&&this._run(this._lastQuery))});return}this._started=!0;const t=this._snapshot(),e=L(this.value);if(e!==null){const n=p(this.value?.state)?this.value.state:{};this._selected=e,this._restored=!0,this._contact=R(n.contact),this._term=e.postcode.trim(),this._country=e.country_id,this._report();return}const s=t?.shippingAddress??null;this._contact={firstname:s?.firstname??"",lastname:s?.lastname??"",telephone:s?.telephone??""},this._term=s?.postcode?.trim()??"",this._country=s?.country_id??"",this._emitValidity(),this._term!==""?this._run({kind:"term",term:this._term}):this._run({kind:"all",initial:!0})}disconnectedCallback(){super.disconnectedCallback(),this._unsubscribe?.(),this._unsubscribe=null,this._abort?.abort(),this._abort=null,this._seq+=1,this._list==="loading"&&(this._list="idle")}validate(){return this._showErrors=!0,this._selected!==null&&this._reportedKey!==this._key()&&this._report(),this._problem()===null?(this._searchError="",!0):(this._selected===null?(this._searchError=this._t(w),this._focusAfterRender="search"):this._missing().some(e=>this._collects(e))&&(this._focusAfterRender="contact"),this.requestUpdate(),this._emitValidity(),!1)}async getUpdateComplete(){const t=await super.getUpdateComplete(),e=Array.from(this.querySelectorAll("hc-point-search, hc-point-card, hc-point-map"));return await Promise.all(e.map(s=>s.updateComplete)),t}willUpdate(t){t.has("options")&&(this._settings=S(this.options)),t.has("value")&&this.hasUpdated&&this._onValue()}updated(){const t=this.querySelector("hc-point-search"),e=this._focusAfterRender;if(this._focusAfterRender=null,e==="card"){const s=this.querySelector("hc-point-card");s?.updateComplete.then(()=>s.focusHeading())}else if(e==="search")t?.updateComplete.then(()=>t.focusField());else if(e==="contact"){const s=["firstname","lastname","telephone"].find(n=>this._contact[n].trim()===""&&(n!=="telephone"||this._telephoneRequired()));s!==void 0&&this.querySelector(`#${this._id}-${s}`)?.focus()}}render(){const t=this._selected===null||this._editing,e=t?"":this._uncollectable(),s=e!==""&&(!this._restored||this._showErrors);return c`
            <div class="space-y-4" data-store-pickup>
                <h3 class="text-base font-semibold text-brand" data-store-pickup-heading>${this._t("Pick up in store")}</h3>
                ${this._settings.nameOnAddress==="collector"?this._renderContact():h}
                ${t?this._renderSearch():this._renderSelected()}
                <p role="status"
                   class="${t?"min-h-5":s?"":"sr-only"} text-sm ${e!==""||this._statusError?"text-danger":"text-muted"}"
                   data-store-pickup-status>${e!==""?e:this._statusText}</p>
                ${t?this._renderResults():h}
            </div>
        `}_renderContact(){const t=(e,s,n,o)=>{const r=`${this._id}-${e}`,l=e!=="telephone"||this._telephoneRequired(),_=l&&this._showErrors&&this._contact[e].trim()===""?this._t(st):"";return c`
                <div class="hc-field">
                    <label class="hc-label" for=${r}>
                        ${s}
                        ${l?c`<span aria-hidden="true" class="text-danger">*</span>`:h}
                    </label>
                    <input id=${r} type=${o} name="hc_pickup_${e}" class="hc-input"
                           autocomplete=${n}
                           .value=${this._contact[e]}
                           ?required=${l}
                           ?readonly=${this._locked}
                           aria-invalid=${_?"true":h}
                           aria-describedby=${_?`${r}-message`:h}
                           data-store-pickup-contact-field=${e}
                           @input=${g=>this._onContactInput(e,g)}
                           @change=${this._onContactChange} />
                    <p id="${r}-message" class=${_?"hc-error":"hc-hint"}>${_}</p>
                </div>`};return c`
            <fieldset class="hc-field" data-store-pickup-contact>
                <legend class="hc-label">${this._t("Who collects the order")}</legend>
                <div class="hc-field-row hc-field-row-3 mt-2">
                    ${t("firstname",this._t("First Name"),"given-name","text")}
                    ${t("lastname",this._t("Last Name"),"family-name","text")}
                    ${t("telephone",this._t("Phone Number"),"tel","tel")}
                </div>
            </fieldset>
        `}_renderSearch(){const e=typeof navigator<"u"&&navigator.geolocation!==void 0?["postcode","city","geolocation"]:["postcode","city"],s=this._settings;return c`
            <div class="space-y-3" data-store-pickup-search>
                <hc-point-search
                    class="block"
                    label=${this._t("Find a store")}
                    .term=${this._term}
                    ?busy=${this._list==="loading"}
                    .searchBy=${e}
                    .minLength=${W}
                    .debounceMs=${Y}
                    placeholder=${this._t("Postcode or city")}
                    autocomplete="postal-code"
                    buttonLabel=${this._t("Search")}
                    locateLabel=${this._t("Use my location")}
                    error=${this._searchError}
                    ?disabled=${this._locked}
                    @point-search=${this._onSearch}
                    @point-locate=${this._onLocate}></hc-point-search>
                ${s.skus.length>0?c`<label class="flex min-h-6 cursor-pointer items-center gap-2 text-sm text-brand">
                        <input type="checkbox"
                               class="h-4 w-4 shrink-0 rounded border-field text-accent focus:ring-2 focus:ring-accent"
                               .checked=${!this._filtered}
                               ?disabled=${this._locked}
                               data-store-pickup-unfiltered
                               @change=${this._onFilterChange} />
                        <span>${this._t("Show stores without all items")}</span>
                    </label>`:h}
                ${this._renderMap(this._rows.map(n=>C(n.location,n.distanceKm)))}
            </div>
        `}_renderResults(){const t=this._list==="loading",e=`${this._id}-results-label`;return c`
            <div aria-busy=${t?"true":"false"} data-store-pickup-results>
                ${t?c`<div aria-hidden="true" data-store-pickup-skeleton>
                        <div class="h-5"></div>
                        <div class="mt-2 space-y-2">
                            <div class="h-24 rounded-control border border-subtle bg-surface-raised motion-safe:animate-pulse"></div>
                            <div class="h-24 rounded-control border border-subtle bg-surface-raised motion-safe:animate-pulse"></div>
                        </div>
                    </div>`:this._list==="ready"&&this._rows.length>0?c`
                            <p id=${e} class="text-sm font-semibold text-brand">${this._t("Store list")}</p>
                            <div role="radiogroup" aria-labelledby=${e} class="mt-2 space-y-2" data-store-pickup-list>
                                ${j(this._rows,s=>s.location.pickup_location_code,(s,n)=>this._renderRow(s,n))}
                            </div>`:h}
            </div>
        `}_renderRow(t,e){const{location:s}=t,n=s.pickup_location_code,o=`${this._id}-location-${e}`,r=this._availabilityNote(s),l=this._isSelectable(s),_=l&&this._candidate===n,g=t.distanceKm===null?"":H(t.distanceKm*1e3,this._settings.distanceUnit,this._snapshot()?.locale??"en_US"),x=`${s.postcode} ${s.city}`.trim(),N=[`${o}-name`,g?`${o}-distance`:"",s.street?`${o}-street`:"",x?`${o}-city`:""].filter(M=>M!=="").join(" "),$=_?"text-brand":"text-muted";return c`
            <div class="min-h-24 rounded-control border-2 p-3 ${_?"border-accent bg-accent/5 forced-colors:border-[Highlight]":"border-subtle bg-surface"}"
                 data-store-pickup-location=${n}>
                <label class="flex min-h-6 items-start gap-3 ${l?"cursor-pointer":"cursor-not-allowed"}">
                    <input type="radio"
                           name="${this._id}-location"
                           class="mt-0.5 h-5 w-5 shrink-0 border-field text-accent focus:ring-2 focus:ring-accent"
                           .value=${n}
                           .checked=${_}
                           ?disabled=${!l||this._locked}
                           aria-labelledby=${N}
                           aria-describedby=${r!==null?`${o}-availability`:h}
                           data-store-pickup-radio=${n}
                           @change=${()=>this._onCandidate(n)} />
                    <span class="min-w-0 flex-1">
                        <span id="${o}-name" class="block text-sm font-medium text-brand break-words">${s.name}</span>
                        ${g?c`<span id="${o}-distance" class="block text-sm ${$}">${g}</span>`:h}
                        ${s.street?c`<span id="${o}-street" class="block text-sm ${$} break-words">${s.street}</span>`:h}
                        ${x?c`<span id="${o}-city" class="block text-sm ${$}">${x}</span>`:h}
                        ${r!==null?c`<span id="${o}-availability"
                                         class="mt-1 block text-sm ${r.unavailable?"text-danger":$}"
                                         data-store-pickup-availability>${r.text}</span>`:h}
                    </span>
                </label>
                ${_?c`<button type="button"
                                   class="mt-3 inline-flex min-h-11 items-center justify-center rounded-control border border-accent bg-accent px-4 text-sm font-semibold text-on-accent focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2"
                                   ?disabled=${this._locked}
                                   aria-describedby="${o}-name"
                                   data-store-pickup-collect
                                   @click=${()=>this._onCollect(n)}>${this._t("Collect here")}</button>`:h}
            </div>
        `}_renderSelected(){const t=this._selected;if(t===null)return h;const e=t.description?this._sanitize(t.description):"";return c`
            <div class="space-y-3" data-store-pickup-selected>
                <hc-point-card
                    class="block"
                    .point=${C(t,t.extension_attributes?.hyperion_distance_km??null)}
                    heading=${this._t("Pick up at")}
                    changeLabel=${this._t("Change store")}
                    .directionsUrl=${this._directionsUrl(t)}
                    directionsLabel=${this._t("Get directions")}
                    newTabLabel=${this._t("(opens in a new tab)")}
                    distanceUnit=${this._settings.distanceUnit}
                    locale=${this._snapshot()?.locale??"en_US"}
                    ?disabled=${this._locked}
                    data-store-pickup-card
                    @point-change=${this._onChangeStore}></hc-point-card>
                ${e!==""?c`<details ?open=${!this._restored} class="text-sm" data-store-pickup-details>
                        <summary class="inline-flex min-h-6 cursor-pointer items-center font-medium text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">${this._t("Opening hours and information")}</summary>
                        <div class="mt-2 space-y-2 break-words text-brand" data-store-pickup-description>${D(e)}</div>
                    </details>`:h}
                ${this._renderMap([C(t)])}
            </div>
        `}_renderMap(t){return this._settings.map===null?h:c`<hc-point-map
            class="block"
            .adapter=${this._settings.map}
            .points=${t}
            .selectedId=${this._selected?.pickup_location_code??null}
            locale=${this._snapshot()?.locale??"en_US"}
            showLabel=${this._t("Show map")}
            hideLabel=${this._t("Hide map")}
            errorText=${this._t("The map could not be loaded.")}
            ?disabled=${this._locked}
            data-store-pickup-map
            @point-select=${this._onMapSelect}></hc-point-map>`}_availabilityNote(t){if(!this._filtered)return k.has(t.pickup_location_code)?null:{text:this._t("Availability of your items is not confirmed at this store."),unavailable:!0};if(!this._settings.showAvailability)return null;const e=t.extension_attributes?.hyperion_availability??null;return e==="all"?{text:this._t("All items available"),unavailable:!1}:e==="partial"?{text:this._t("Some items are not available at this store"),unavailable:!0}:e==="none"?{text:this._t("Your items are not available at this store"),unavailable:!0}:null}_isSelectable(t){if(!this._filtered)return k.has(t.pickup_location_code);const e=t.extension_attributes?.hyperion_availability??null;return e===null||e==="all"}_onSearch(t){if(this._locked)return;const e=t.detail.term.trim();this._term=e,this._run(e===""?{kind:"all",initial:!1}:{kind:"term",term:e})}_onLocate(){if(this._locked)return;const t=typeof navigator>"u"?void 0:navigator.geolocation,e=()=>{this._setStatus(this._t("Location unavailable, search by postcode instead."),!0),this._focusAfterRender="search",this.requestUpdate()};if(t===void 0){e();return}t.getCurrentPosition(s=>{this.isConnected&&this._run({kind:"geo",lat:s.coords.latitude,lng:s.coords.longitude})},()=>{this.isConnected&&e()},{timeout:1e4,maximumAge:3e5})}_onFilterChange(t){this._filtered=!t.currentTarget.checked;const e=this._lastQuery;e!==null&&this._run(e)}_onCandidate(t){this._locked||(this._candidate=t)}_onCollect(t){if(this._locked)return;const e=this._rows.find(s=>s.location.pickup_location_code===t);e===void 0||!this._isSelectable(e.location)||this._choose(e.location)}_onMapSelect(t){if(this._locked)return;const e=this._rows.find(s=>s.location.pickup_location_code===t.detail.id);e===void 0||!this._isSelectable(e.location)||this._choose(e.location)}_onChangeStore(){this._locked||(this._editing=!0,this._candidate=this._selected?.pickup_location_code??null,this._focusAfterRender="search",this._rows.length===0&&this._list!=="loading"&&this._run(this._term!==""?{kind:"term",term:this._term}:{kind:"all",initial:!1}))}_onContactInput(t,e){this._contact={...this._contact,[t]:e.currentTarget.value}}_onContactChange(){this._selected!==null&&this._reportedKey!==this._key()?this._report():this._emitValidity()}_choose(t){const e=this._selected?.pickup_location_code===t.pickup_location_code;this._selected=t,this._restored=!1,this._editing=!1,this._candidate=null,this._searchError="",this._setStatus("",!1),this._focusAfterRender="card",(!e||this._reportedKey!==this._key())&&this._report()}_report(){const t=this._selected;if(t===null){this._emitValidity();return}const e=this._contact;this._emit("hyperion-shipping:address-override",{address:U(t,e,this._settings.nameOnAddress),keepContact:!1,separateBilling:!0}),this._emit("hyperion-shipping:data",{address:{pickup_location_code:t.pickup_location_code},summary:{label:this._t("Pick up at"),lines:z(t)},state:{location:JSON.parse(JSON.stringify(I.get(t)??t)),contact:{firstname:e.firstname,lastname:e.lastname,telephone:e.telephone}}}),this._reportedKey=this._key(),this._validity=null,this._emitValidity()}_onValue(){const t=L(this.value);if(t===null){if(this.value!==null||this._selected===null)return;const s=this.contains(document.activeElement);this._selected=null,this._editing=!1,this._candidate=null,this._reportedKey=null,this._setStatus(this._t(tt),!0),s&&(this._focusAfterRender="search"),this._emitValidity();return}if(t.pickup_location_code===this._selected?.pickup_location_code)return;const e=p(this.value?.state)?this.value.state:{};this._selected=t,this._restored=!0,this._editing=!1,this._contact=R(e.contact),this._reportedKey=this._key(),this._validity=null,this._emitValidity()}_key(){const t=this._contact;return JSON.stringify([this._selected?.pickup_location_code??null,t.firstname,t.lastname,t.telephone])}_collects(t){return this._settings.nameOnAddress==="collector"&&nt.includes(t)}_telephoneRequired(){return this._selected!==null&&B(this._selected,this._settings.nameOnAddress)}_missing(){return this._selected===null?[]:O(this._selected,this._contact,this._settings.nameOnAddress)}_uncollectable(){const t=this._missing().filter(s=>!this._collects(s));if(t.length===0)return"";const e=t.map(s=>this._t(ot[s]??s));return this._t(it,{fields:e.join(", ")})}_problem(){if(this._selected===null)return this._t(w);const t=this._uncollectable();return t!==""?t:this._missing().length>0?this._t(X):null}_shipsToSelected(){const t=this._selected,e=this._snapshot()?.shippingAddress??null;return t===null||e===null?!1:e.country_id===t.country_id&&e.postcode===t.postcode&&e.city===t.city&&e.street.length===1&&e.street[0]===t.street}_body(t){const e=this._settings,s=t.kind==="term"?t.term:"",n=this._country||e.defaultCountryId,o=this._filtered&&e.skus.length>0?{extension_attributes:{products_info:e.skus.map(r=>({sku:r.sku,extension_attributes:{hyperion_qty:r.qty}}))}}:{};return{searchRequest:{...s!==""?{area:{radius:e.searchRadiusKm,searchTerm:`${s}${e.delimiter}${n}`}}:{},scopeType:"website",scopeCode:e.websiteCode,pageSize:s!==""?e.searchLimit:P,currentPage:1,...o}}}_cacheKey(t){const e=t.kind==="term"?t.term.trim().toLowerCase():"",s=t.kind==="term"?this._country||this._settings.defaultCountryId:"";return JSON.stringify([e===""?"all":"area",e,s,this._filtered])}async _fetch(t,e){const s=this._cacheKey(t),n=b.get(s);if(n!==void 0)return n;const o=await this.context.rest(J,{method:"POST",body:this._body(t),signal:e}),r=at(o);return this._noteFulfilling(r),T(s,r),r}_noteFulfilling(t){if(this._filtered)for(const e of t.items){const s=e.extension_attributes?.hyperion_availability??null;(s===null||s==="all")&&k.add(e.pickup_location_code)}}async _run(t){const e=this.context;if(!e||typeof e.rest!="function")return;dt(lt(this._settings.skus)),this._abort?.abort();const s=new AbortController;this._abort=s;const n=++this._seq;this._lastQuery=t;const o={kind:"all",initial:!1};b.get(this._cacheKey(t.kind==="geo"?o:t))===void 0&&(this._list="loading",this._setStatus(this._t("Searching..."),!1));try{let l=await this._fetch(t.kind==="geo"?o:t,s.signal);if(n!==this._seq)return;if(t.kind==="term"&&l.items.length===0&&l.fallback!==!0){const _=await this._fetch(o,s.signal);if(n!==this._seq)return;_.items.length>0&&(l={..._,fallback:!0},T(this._cacheKey(t),l))}this._show(t,l)}catch(l){if(n!==this._seq||ct(l,s.signal))return;console.error("[hyperion-checkout] the pickup locations could not be read",l),this._rows=[],this._list="idle",this._setStatus(this._t(et),!0)}finally{n===this._seq&&(this._abort=null)}}_show(t,e){let s;if(t.kind==="geo"?s=e.items.map(n=>({location:n,distanceKm:n.latitude!=null&&n.longitude!=null?Q(t,{lat:n.latitude,lng:n.longitude}):null})).filter(n=>n.distanceKm!==null&&n.distanceKm<=this._settings.searchRadiusKm).sort((n,o)=>n.distanceKm-o.distanceKm):s=e.items.map(n=>({location:n,distanceKm:e.fallback===!0?null:n.extension_attributes?.hyperion_distance_km??null})),t.kind==="all"&&t.initial&&e.total>this._settings.searchLimit){s=[],this._list="idle",this._rows=s,this._setStatus("",!1);return}this._rows=s,this._list="ready",this._candidate!==null&&!s.some(n=>n.location.pickup_location_code===this._candidate)&&(this._candidate=null),s.length===0?this._setStatus(this._t("No store matches your search."),!1):e.fallback===!0?this._setStatus(this._t("Showing all stores: distances are not available."),!1):this._setStatus(this._t("Stores found: {count}",{count:s.length}),!1)}_setStatus(t,e){this._statusText=t,this._statusError=e}_subscribe(){if(this._unsubscribe!==null||!this.context||typeof this.context.subscribe!="function")return;const t=s=>{const n=s.isPlacingOrder===!0;n!==this._locked&&(this._locked=n)},e=this._snapshot();e!==null&&t(e),this._unsubscribe=this.context.subscribe(t)}_snapshot(){try{return this.context?this.context.snapshot():null}catch(t){return console.error("[hyperion-checkout] the store pickup kit could not read the checkout",t),null}}_emitValidity(){const t=this._problem(),e=t===null?"valid":`invalid:${t}`;this._validity!==e&&(this._validity=e,t===null?this._emit("hyperion-shipping:valid",{}):this._emit("hyperion-shipping:invalid",{message:t}))}_emit(t,e){this.dispatchEvent(new CustomEvent(t,{detail:e,bubbles:!0,composed:!0}))}_directionsUrl(t){const e=this._settings.directionsUrl;return e===null||t.latitude==null||t.longitude==null?null:e.replace(/\{lat\}/g,encodeURIComponent(String(t.latitude))).replace(/\{lng\}/g,encodeURIComponent(String(t.longitude)))}_sanitize(t){try{return this.context?this.context.sanitizeHtml(t):""}catch(e){return console.error("[hyperion-checkout] the store pickup kit could not sanitize a store description",e),""}}_t(t,e){const s=this.context?.t;if(typeof s!="function")return t;try{return s.call(this.context,t,e)}catch(n){return console.error("[hyperion-checkout] the store pickup kit could not translate a phrase",n),t}}}d([v({attribute:!1})],a.prototype,"context");d([v({attribute:!1})],a.prototype,"options");d([v({attribute:!1})],a.prototype,"method");d([v({attribute:!1})],a.prototype,"value");d([u()],a.prototype,"_selected");d([u()],a.prototype,"_editing");d([u()],a.prototype,"_candidate");d([u()],a.prototype,"_contact");d([u()],a.prototype,"_showErrors");d([u()],a.prototype,"_rows");d([u()],a.prototype,"_list");d([u()],a.prototype,"_statusText");d([u()],a.prototype,"_statusError");d([u()],a.prototype,"_searchError");d([u()],a.prototype,"_term");d([u()],a.prototype,"_filtered");d([u()],a.prototype,"_locked");d([u()],a.prototype,"_restored");customElements.get(E)||customElements.define(E,a);export{P as ALL_LOCATIONS_PAGE_SIZE,Z as CACHE_LIMIT,W as MIN_TERM_LENGTH,J as PICKUP_LOCATIONS_PATH,Y as SEARCH_DEBOUNCE_MS,E as STORE_PICKUP_TAG,a as StorePickupKit,K as parseLocation,S as readSettings,yt as resetStorePickupAnswers,C as toPickupPoint};
//# sourceMappingURL=store-pickup-BJBvd5IG.js.map
