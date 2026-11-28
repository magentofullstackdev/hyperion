// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Registers <hyperion-tab> and <hyperion-tabs> through `hyperion.define()`
// (lib/registry.js): a tag a child theme claimed first keeps the child's class.
// Before the theme entry has run, the definition waits in `window.hyperionQueue`.
import { HyperionTab, HyperionTabs } from './tabs.js';

const TAGS = [['hyperion-tab', HyperionTab], ['hyperion-tabs', HyperionTabs]];
const define = window.hyperion?.define ?? ((tag, cls) => (window.hyperionQueue = window.hyperionQueue || []).push([tag, cls]));
// A child theme may replace one of the two elements and keep the other: the
// tag it already defined is left alone here, without the registry's warning.
for (const [tag, cls] of TAGS) {
    if (!customElements.get(tag)) define(tag, cls);
}
