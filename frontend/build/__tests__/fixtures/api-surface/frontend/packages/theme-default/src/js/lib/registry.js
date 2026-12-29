// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

window.hyperionQueue = window.hyperionQueue ?? [];
window.hyperionQueue = { push: (item) => item() };
window.hyperion = { ...window.hyperion, define: (tag, element) => customElements.define(tag, element) };
