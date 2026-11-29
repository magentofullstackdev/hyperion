// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Registers <hyperion-accordion-item> and <hyperion-accordion> through `hyperion.define()`
// (lib/registry.js). A tag that is already claimed (a child theme defined
// it first) is left alone without a warning: the module also runs when
// another element of its chunk was requested. Before the theme entry has
// run, the definition waits in `window.hyperionQueue`.
import { HyperionAccordion, HyperionAccordionItem } from './accordion.js';

const TAGS = [['hyperion-accordion-item', HyperionAccordionItem], ['hyperion-accordion', HyperionAccordion]];
const define = window.hyperion?.define ?? ((tag, cls) => (window.hyperionQueue = window.hyperionQueue || []).push([tag, cls]));
for (const [tag, cls] of TAGS) {
    if (!window.hyperion?.isClaimed?.(tag) && !customElements.get(tag)) define(tag, cls);
}
