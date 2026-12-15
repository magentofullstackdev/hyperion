// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** One name in the spellings a scaffold needs. */

/** `DemoPay`, `demo_pay` and `SEOTools` as kebab case. */
export const kebab = (value) => value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .replace(/_+/g, '-')
    .toLowerCase();

/** `demo-pay` as `DemoPay`. */
export const pascal = (value) => value.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('');

/** `demo-pay` as `demo_pay`. */
export const snake = (value) => value.replaceAll('-', '_');
