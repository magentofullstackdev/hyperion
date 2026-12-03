#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Lighthouse CI on four page types of a Hyperion store: home, a category, a
// simple product and the cart with one item. The cart needs a session: a
// Playwright prelude adds a product and hands its cookies to Lighthouse as a
// Cookie header (that collection runs on its own, so the other pages load
// as a first-time visitor).
//
// Usage: node e2e/lighthouse.mjs <baseUrl> [--category /path] [--product /path]
// Run from frontend/ (lighthouserc.cjs). Writes the reports to
// LHCI_OUTPUT_DIR (default .lighthouseci/reports) and prints a median table.
// Exit 1 when a collection or the assertion step fails; the assertions of
// lighthouserc.cjs are warnings, so a missed budget alone does not fail.
// CHROME_PATH defaults to Playwright's Chromium; PW_HOST_RESOLVER works as in
// the other scripts.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const argv = process.argv.slice(2);
const base = (argv[0] ?? '').replace(/\/?$/, '/');
if (!/^https?:\/\//.test(base)) {
    console.error('usage: node e2e/lighthouse.mjs <baseUrl> [--category /path] [--product /path]');
    process.exit(2);
}
const option = (name, fallback) => {
    const i = argv.indexOf(name);
    return i > 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const url = (p) => new URL(p.replace(/^\//, ''), base).href;
const pages = {
    home: url('/'),
    category: url(option('--category', '/gear/bags.html')),
    product: url(option('--product', '/joust-duffle-bag.html')),
    cart: url('/checkout/cart/'),
};

const env = { ...process.env, CHROME_PATH: process.env.CHROME_PATH || chromium.executablePath() };
const lhci = (args) => execFileSync('pnpm', ['exec', 'lhci', ...args, '--config=lighthouserc.cjs'], { stdio: 'inherit', env });

// The cart prelude: one simple product added through the product page.
const launchArgs = process.env.PW_HOST_RESOLVER ? [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] : [];
const browser = await chromium.launch({ headless: true, args: launchArgs });
const context = await browser.newContext({ ignoreHTTPSErrors: true });
const page = await context.newPage();
await page.goto(pages.product, { waitUntil: 'networkidle' });
const added = page.waitForResponse((r) => r.request().method() === 'POST' && /checkout\/cart\/add/.test(r.url()), { timeout: 30000 });
await page.click('#product_addtocart_form button[type="submit"]');
await added;
await page.goto(pages.cart, { waitUntil: 'networkidle' });
const items = await page.locator('[data-hyperion-qty]').count();
const cookies = (await context.cookies(base)).map((c) => `${c.name}=${c.value}`).join('; ');
await browser.close();
if (items < 1) {
    console.error('lighthouse: the cart prelude did not leave an item in the cart');
    process.exit(1);
}

rmSync('.lighthouseci', { recursive: true, force: true });
lhci(['collect', `--url=${pages.home}`, `--url=${pages.category}`, `--url=${pages.product}`]);
// --additive: without it this collection clears the runs of the first one.
lhci(['collect', '--additive', `--url=${pages.cart}`, `--settings.extraHeaders=${JSON.stringify({ Cookie: cookies })}`]);

// Median table of the collected runs (lhr-*.json of .lighthouseci).
const runs = readdirSync('.lighthouseci').filter((f) => /^lhr-.*\.json$/.test(f))
    .map((f) => JSON.parse(readFileSync(path.join('.lighthouseci', f), 'utf8')));
const median = (values) => {
    const v = values.filter((x) => typeof x === 'number').sort((a, b) => a - b);
    return v.length ? v[Math.floor(v.length / 2)] : null;
};
const rows = [];
for (const [role, target] of Object.entries(pages)) {
    const lhrs = runs.filter((r) => r.requestedUrl === target || r.finalDisplayedUrl === target);
    const metric = (fn) => median(lhrs.map(fn));
    const summary = (type, key) => (r) => r.audits['resource-summary']?.details?.items?.find((i) => i.resourceType === type)?.[key];
    rows.push({
        page: role,
        runs: lhrs.length,
        performance: metric((r) => r.categories.performance?.score),
        accessibility: metric((r) => r.categories.accessibility?.score),
        bestPractices: metric((r) => r.categories['best-practices']?.score),
        seo: metric((r) => r.categories.seo?.score),
        cls: metric((r) => r.audits['cumulative-layout-shift']?.numericValue),
        tbt: metric((r) => r.audits['total-blocking-time']?.numericValue),
        lcp: metric((r) => r.audits['largest-contentful-paint']?.numericValue),
        scriptBytes: metric(summary('script', 'transferSize')),
        stylesheetBytes: metric(summary('stylesheet', 'transferSize')),
        thirdPartyRequests: metric(summary('third-party', 'requestCount')),
    });
}
console.table(rows);
console.log(JSON.stringify({ lighthouse: rows }));

lhci(['assert']);
lhci(['upload']);
