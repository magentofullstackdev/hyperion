// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { Beta } from './pair.js';

const TAGS = [['hyperion-beta', Beta]];
for (const [tag, cls] of TAGS) window.hyperion.define(tag, cls);
