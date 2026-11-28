// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Registers <hyperion-wishlist-sidebar> through `hyperion.define()`
// (lib/registry.js): a tag a child theme claimed first keeps the child's class.
// Before the theme entry has run, the definition waits in `window.hyperionQueue`.
import { HyperionWishlistSidebar } from './wishlist-sidebar.js';

const define = window.hyperion?.define ?? ((tag, cls) => (window.hyperionQueue = window.hyperionQueue || []).push([tag, cls]));
define('hyperion-wishlist-sidebar', HyperionWishlistSidebar);
