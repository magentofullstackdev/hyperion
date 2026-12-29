// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

const PARTS = ['one', 'two'];
if (process.argv.length < 3) {
    console.error(`usage: node ${process.argv[1].split('/').pop()} <baseUrl> [--only=${PARTS.join(',')}]`);
}
