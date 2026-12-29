// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** What an element reads. */
export interface FixtureContext {
    /** Two part version. */
    readonly apiVersion: string;
    refresh(force?: boolean): Promise<void>;
}
