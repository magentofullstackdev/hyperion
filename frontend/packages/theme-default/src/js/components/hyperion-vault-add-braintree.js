// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Registers <hyperion-vault-add-braintree> through `hyperion.define()`
// (lib/registry.js). A tag that is already claimed (a child theme defined
// it first) is left alone without a warning. Before the theme entry has run,
// the definition waits in `window.hyperionQueue`.
import { HyperionVaultAddBraintree } from './vault-add-braintree.js';

const TAG = 'hyperion-vault-add-braintree';
const define = window.hyperion?.define ?? ((tag, cls) => (window.hyperionQueue = window.hyperionQueue || []).push([tag, cls]));
if (!window.hyperion?.isClaimed?.(TAG)) define(TAG, HyperionVaultAddBraintree);
