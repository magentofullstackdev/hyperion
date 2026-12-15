// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { LitElement, css, html } from 'lit';

/**
 * A shadow element of the fixture.
 *
 * @summary The beta element.
 *
 * @attr size - Size of the box.
 *
 * @slot - The content.
 * @csspart box - The box.
 * @cssproperty --beta-gap - Gap of the box.
 *
 * @example
 * <hyperion-beta size="2">Content</hyperion-beta>
 */
export class Beta extends LitElement {
    static properties = {
        size: { type: Number },
    };

    static styles = css`:host { display: block; }`;

    render() {
        return html`<div part="box"><slot></slot></div>`;
    }
}

/**
 * The child element of the fixture pair.
 *
 * @summary The gamma element.
 *
 * @attr name - Name of the item.
 *
 * @example
 * <hyperion-gamma name="first"></hyperion-gamma>
 */
export class Gamma extends LitElement {
    static properties = {
        name: { type: String },
    };

    render() {
        return html`<slot></slot>`;
    }
}
