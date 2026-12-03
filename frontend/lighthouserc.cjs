// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Lighthouse CI configuration of the end-to-end stack (.github/e2e), run by
// e2e/lighthouse.mjs: home, a category, a simple product and the cart, mobile
// preset (Lighthouse's default: Moto G Power emulation, simulated throttling
// with a 4x CPU slowdown), three runs per page, the median judged.
//
// The assertions are warnings: the budgets are written from the medians of
// the CI runner itself (five runs), not from a workstation, and become errors
// then. The values below are the reference measured on the stack locally
// (docs/development.md, "Lighthouse").
const chromeFlags = ['--ignore-certificate-errors', '--no-sandbox', '--headless=new'];
if (process.env.PW_HOST_RESOLVER) {
    // Lighthouse splits the flag string on spaces outside quotes, and a rule
    // ("MAP host ip") has spaces.
    chromeFlags.push(`--host-resolver-rules="${process.env.PW_HOST_RESOLVER}"`);
}

const warn = (options) => ['warn', { aggregationMethod: 'median', ...options }];

module.exports = {
    ci: {
        collect: {
            numberOfRuns: 3,
            chromePath: process.env.CHROME_PATH || undefined,
            settings: {
                chromeFlags: chromeFlags.join(' '),
                throttling: { cpuSlowdownMultiplier: 4 },
                skipAudits: ['uses-http2'],
            },
        },
        assert: {
            assertions: {
                'categories:performance': warn({ minScore: 0.9 }),
                'categories:accessibility': warn({ minScore: 0.9 }),
                'categories:best-practices': warn({ minScore: 0.9 }),
                'categories:seo': warn({ minScore: 0.9 }),
                'cumulative-layout-shift': warn({ maxNumericValue: 0 }),
                'total-blocking-time': warn({ maxNumericValue: 200 }),
                'resource-summary:script:size': warn({ maxNumericValue: 120000 }),
                'resource-summary:stylesheet:size': warn({ maxNumericValue: 50000 }),
                'resource-summary:third-party:count': warn({ maxNumericValue: 0 }),
            },
        },
        upload: {
            target: 'filesystem',
            outputDir: process.env.LHCI_OUTPUT_DIR || '.lighthouseci/reports',
        },
    },
};
