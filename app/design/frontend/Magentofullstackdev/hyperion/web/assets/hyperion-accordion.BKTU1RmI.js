var y=Object.defineProperty;var v=(r,e,t)=>e in r?y(r,e,{enumerable:!0,configurable:!0,writable:!0,value:t}):r[e]=t;var s=(r,e,t)=>v(r,typeof e!="symbol"?e+"":e,t);import{a as p,i as u,b as m}from"./entry.CA2vPW3l.js";import{r as b}from"./header.BWasWYbU.js";let _=0;class c extends p{constructor(){super(),this.label="",this.open=!1,this._uid=`hacc-${++_}`}_toggle(){this.dispatchEvent(new CustomEvent("hyperion-accordion-item-toggle",{bubbles:!0,composed:!0,detail:{item:this}}))}_onKeyDown(e){switch(e.key){case"Enter":case" ":e.preventDefault(),this._toggle();break;case"ArrowDown":e.preventDefault(),this.dispatchEvent(new CustomEvent("hyperion-accordion-item-focus-next",{bubbles:!0,composed:!0,detail:{item:this,direction:1}}));break;case"ArrowUp":e.preventDefault(),this.dispatchEvent(new CustomEvent("hyperion-accordion-item-focus-next",{bubbles:!0,composed:!0,detail:{item:this,direction:-1}}));break}}focusHeader(){var e,t;(t=(e=this.shadowRoot)==null?void 0:e.querySelector('[part="header"]'))==null||t.focus()}render(){const e=this._uid;return m`
            <div part="item">
                <button
                    part="header"
                    role="button"
                    aria-expanded="${this.open}"
                    aria-controls="hacc-body-${e}"
                    id="hacc-trigger-${e}"
                    @click=${this._toggle}
                    @keydown=${this._onKeyDown}
                >
                    <span>${this.label}</span>
                    <span aria-hidden="true">${this.open?"−":"+"}</span>
                </button>
                <div
                    part="body"
                    role="region"
                    id="hacc-body-${e}"
                    aria-labelledby="hacc-trigger-${e}"
                    ?hidden=${!this.open}
                >
                    <slot></slot>
                </div>
            </div>
        `}}s(c,"properties",{label:{type:String},open:{type:Boolean,reflect:!0}}),s(c,"styles",[u`
        :host {
            display: block;
        }

        [part="header"] {
            display: flex;
            align-items: center;
            justify-content: space-between;
            width: 100%;
            background: var(--accordion-header-background, rgb(var(--color-surface-raised)));
            color: var(--accordion-header-color, rgb(var(--color-secondary)));
            border: none;
            cursor: pointer;
            padding: var(--accordion-header-padding, 1rem);
            text-align: start;
        }

        [part="header"]:focus-visible {
            outline: 2px solid rgb(var(--color-primary));
            outline-offset: 2px;
        }

        [part="body"] {
            padding: var(--accordion-body-padding, 1rem);
        }

        [part="body"][hidden] {
            display: none;
        }

        [part="item"] {
            border-bottom: 1px solid var(--accordion-border-color, rgb(var(--color-subtle)));
        }
    `,b]);class d extends p{constructor(){super(),this.allowMultiple=!1,this._openItems=new Set,this._itemCount=0,this._onItemToggle=this._onItemToggle.bind(this),this._onItemFocusNext=this._onItemFocusNext.bind(this)}connectedCallback(){super.connectedCallback(),this.addEventListener("hyperion-accordion-item-toggle",this._onItemToggle),this.addEventListener("hyperion-accordion-item-focus-next",this._onItemFocusNext)}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener("hyperion-accordion-item-toggle",this._onItemToggle),this.removeEventListener("hyperion-accordion-item-focus-next",this._onItemFocusNext)}_getItems(){return[...this.children].filter(e=>{var t;return((t=e.tagName)==null?void 0:t.toLowerCase())==="hyperion-accordion-item"})}_onSlotChange(){const e=this._getItems();this._itemCount=e.length;const t=e.flatMap((o,i)=>o.open||o.hasAttribute("open")?[i]:[]),n=this.allowMultiple?t:t.slice(0,1);e.forEach((o,i)=>{n.includes(i)||(o.open=!1)}),this._openItems=new Set(n)}_onItemToggle(e){const t=e.detail.item,n=this._getItems(),o=n.indexOf(t);if(o===-1)return;const i=new Set(this._openItems);i.has(o)?(i.delete(o),t.open=!1):(this.allowMultiple||(i.clear(),n.forEach((g,f)=>{f!==o&&(g.open=!1)})),i.add(o),t.open=!0),this._openItems=i}_onItemFocusNext(e){const t=this._getItems(),n=t.indexOf(e.detail.item);if(n===-1)return;const o=n+e.detail.direction;o>=0&&o<t.length&&t[o].focusHeader()}render(){return m`
            <slot @slotchange=${this._onSlotChange}></slot>
        `}}s(d,"properties",{allowMultiple:{type:Boolean,attribute:"allow-multiple",reflect:!0},_openItems:{state:!0},_itemCount:{state:!0}}),s(d,"styles",[u`
        :host {
            --accordion-background: rgb(var(--color-surface));
            --accordion-border-color: rgb(var(--color-subtle));
            --accordion-header-background: rgb(var(--color-surface-raised));
            --accordion-header-color: rgb(var(--color-secondary));
            --accordion-header-padding: 1rem;
            --accordion-body-padding: 1rem;
            display: block;
            background: var(--accordion-background);
            border: 1px solid var(--accordion-border-color);
        }
    `,b]);const w=[["hyperion-accordion-item",c],["hyperion-accordion",d]];var l;const x=((l=window.hyperion)==null?void 0:l.define)??((r,e)=>(window.hyperionQueue=window.hyperionQueue||[]).push([r,e]));var a,h;for(const[r,e]of w)!((h=(a=window.hyperion)==null?void 0:a.isClaimed)!=null&&h.call(a,r))&&!customElements.get(r)&&x(r,e);
//# sourceMappingURL=hyperion-accordion.BKTU1RmI.js.map
