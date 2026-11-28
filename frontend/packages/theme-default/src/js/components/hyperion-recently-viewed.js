// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Registers <hyperion-recently-viewed> through `hyperion.define()`
// (lib/registry.js): a tag a child theme claimed first keeps the child's class.
// Before the theme entry has run, the definition waits in `window.hyperionQueue`.
import { HyperionRecentlyViewed } from './recently-viewed.js';

const define = window.hyperion?.define ?? ((tag, cls) => (window.hyperionQueue = window.hyperionQueue || []).push([tag, cls]));
define('hyperion-recently-viewed', HyperionRecentlyViewed);
