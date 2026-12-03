// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Registers <hyperion-delivery-estimate> through `hyperion.define()`
// (lib/registry.js). A tag that is already claimed (a child theme defined
// it first) is left alone without a warning: the module also runs when
// another element of its chunk was requested. Before the theme entry has
// run, the definition waits in `window.hyperionQueue`.
import { HyperionDeliveryEstimate } from './delivery-estimate.js';

const TAG = 'hyperion-delivery-estimate';
const define = window.hyperion?.define ?? ((tag, cls) => (window.hyperionQueue = window.hyperionQueue || []).push([tag, cls]));
if (!window.hyperion?.isClaimed?.(TAG)) define(TAG, HyperionDeliveryEstimate);
