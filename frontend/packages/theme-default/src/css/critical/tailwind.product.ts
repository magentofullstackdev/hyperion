// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { criticalConfig, FOLD_PRODUCT, PROSE_DEFINITION_LISTS, PROSE_TABLES } from './tailwind';

export default criticalConfig(FOLD_PRODUCT, [...PROSE_TABLES, ...PROSE_DEFINITION_LISTS]);
