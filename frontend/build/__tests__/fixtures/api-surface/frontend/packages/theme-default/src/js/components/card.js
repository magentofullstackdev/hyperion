// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** `[data-hyperion-only-in-a-comment]` is read nowhere. */
export class HyperionCard {
    _part(name) {
        return this.querySelector(`[data-hyperion-card-${name}]`);
    }

    open() {
        this._part('open')?.setAttribute('data-hyperion-written', '');
        if (!this.hasAttribute('data-hyperion-own-state')) this.setAttribute('data-hyperion-own-state', '');
        if (!this.hasAttribute('data-hyperion-guide-state')) this.setAttribute('data-hyperion-guide-state', '');
        return document.querySelector('[data-hyperion-card]') ?? document.querySelector('[data-hyperion-header]');
    }
}
