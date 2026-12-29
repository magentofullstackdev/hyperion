#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Quick lab performance probe for a Hyperion storefront (warm Varnish, second load measured).
// Usage: node e2e/pw-perf.mjs <baseUrl> [[role=]path ...] [--assert] [--json <file>] [--manifest <path>]
// Prints per page: cache status, TTFB, DOMContentLoaded, load, LCP (+ element), CLS, request count,
// transfer size by type and how many requests went to third parties.
//
// With any of the flags, every page is also loaded once more in a fresh context (cold HTTP cache)
// and the result gains a `cold` record: uncompressed document bytes (decoded body), the share of
// leading whitespace in its lines, the inline `<svg>` elements that draw paths, the JavaScript
// requests of that first load and their transferred bytes. `--manifest <path>` (the theme's
// `web/manifest.json`) adds the gzip size of the entry chunk plus its static imports.
//   --assert           exit 1 when a threshold below is missed: the five default pages when no path is
//                      given, or the explicit paths, each written role=/path (home, category, search,
//                      product, cart; a path without a role is refused with --assert)
//   --json <file>      also write the result to <file>
//   --manifest <path>  read the entry size from that build manifest
//
// PW_PERF_PROBES=load,interactions,checkout (or `all`) measures those parts instead of the pages, on the sample
// catalog and a phone profile: the load cost of three pages with a slow CPU, the latency of the storefront's
// interactions, the requests of each step of the guest checkout (lib/perf-probes.mjs defines every number; no
// order is placed). It judges nothing: exit 1 only when an interaction could not be measured.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { PROBE_PARTS, runPerfProbes, trustStore } from './lib/perf-probes.mjs';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
// PW_HOST_RESOLVER="MAP shop.example 10.0.0.4" resolves an install's host
// that is not in /etc/hosts yet (Chromium host resolver rules).
const launchOptions = () => (process.env.PW_HOST_RESOLVER ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] } : {});

// JavaScript requests on a cold first load of a guest, per page role (`cart` is the empty cart). Every
// script counts, third party included. The sample pages need 7 / 11 / 14 / 5 with analytics, reCAPTCHA and the
// express buttons off; each of those adds one request or more, so the limits leave room for them and still
// catch a page that loads its components one file each again (more than twenty requests).
const JS_REQUEST_LIMITS = { home: 10, category: 14, product: 18, cart: 8 };
// Uncompressed document bytes (decimal), per page role; the home page is recorded without a limit.
const HTML_BYTE_LIMITS = { category: 350000, search: 350000, product: 260000 };
// While false, a document above its byte limit is reported as a warning and does not fail `--assert`.
const HTML_LIMITS_ENFORCED = true;
// Gzip bytes of the entry chunk plus the chunks it imports statically (gzip level 9 per file).
const ENTRY_GZIP_LIMIT = 18819;

const args = process.argv.slice(2);
const flags = { assert: false, json: '', manifest: '' };
const positional = [];
for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--assert') flags.assert = true;
    else if (arg === '--json' || arg === '--manifest') {
        const value = args[++i];
        if (!value || value.startsWith('--')) {
            console.error(`${arg} needs a value`);
            process.exit(2);
        }
        flags[arg.slice(2)] = value;
    } else positional.push(arg);
}
const [base, ...paths] = positional;
if (!base) {
    console.error('Usage: node e2e/pw-perf.mjs <baseUrl> [[role=]path ...] [--assert] [--json <file>] [--manifest <path>]');
    process.exit(2);
}
const probes = process.env.PW_PERF_PROBES === 'all' ? PROBE_PARTS : (process.env.PW_PERF_PROBES ?? '').split(',').filter(Boolean);
if (probes.some((part) => !PROBE_PARTS.includes(part))) {
    console.error(`PW_PERF_PROBES: a list of ${PROBE_PARTS.join(', ')}, or all`);
    process.exit(2);
}
const extended = flags.assert || flags.json !== '' || flags.manifest !== '';

const u = makeUrl(await resolveUrlSuffix(base));
if (probes.length) {
    const browser = await chromium.launch({ headless: true, ...(await trustStore(base, launchOptions())) });
    const measured = await runPerfProbes({ browser, base: base.replace(/\/$/, ''), u, parts: probes }).finally(() => browser.close());
    console.log(JSON.stringify(measured, null, 1));
    if (flags.json) writeFileSync(flags.json, JSON.stringify(measured, null, 1) + '\n');
    measured.failures.forEach((line) => console.error(`FAIL ${line}`));
    process.exit(measured.failures.length ? 1 : 0);
}
const defaults = [
    ['home', '/'],
    ['category', u('/women/tops-women.html')],
    ['search', '/catalogsearch/result/?q=jacket'],
    ['product', u('/juno-jacket.html')],
    ['cart', '/checkout/cart/'],
];
// An explicit path may name the role its limits come from: `category=/gear/bags.html`.
const ROLES = [...new Set([...Object.keys(JS_REQUEST_LIMITS), ...Object.keys(HTML_BYTE_LIMITS)])];
const given = paths.map((arg) => {
    const m = arg.match(/^([a-z]+)=(\/.*)$/);
    return m && ROLES.includes(m[1]) ? [m[1], m[2]] : [null, arg];
});
if (flags.assert && given.some(([role]) => role === null)) {
    console.error(`--assert needs a role for every explicit path (${ROLES.join(', ')}), written role=/path, e.g. category=/gear/bags.html; without paths it asserts the default pages`);
    process.exit(2);
}
const list = paths.length ? given : defaults;
const roles = new Map(list.filter(([role]) => role !== null).map(([role, path]) => [path, role]));
const pages = list.map(([, path]) => path);

// The document as text, measured outside the browser: leading whitespace and path-drawing inline SVG.
function documentFacts(html) {
    const lines = html.split('\n');
    const leading = lines.reduce((sum, line) => sum + (line.length - line.trimStart().length), 0);
    const svgs = html.match(/<svg\b[\s\S]*?<\/svg>/gi) ?? [];
    return {
        leadingWhitespaceShare: html.length ? +(leading / html.length).toFixed(3) : 0,
        inlineSvgWithPaths: svgs.filter((svg) => /<(path|circle|rect|polygon|polyline|line|ellipse)\b/i.test(svg)).length,
    };
}

function entryClosureGzip(manifestPath) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const entryKey = Object.keys(manifest).find((key) => manifest[key].isEntry && manifest[key].name === 'entry')
        ?? 'src/js/entry.js';
    if (!manifest[entryKey]) throw new Error(`no entry chunk in ${manifestPath}`);
    const seen = new Set();
    const walk = (key) => {
        if (seen.has(key) || !manifest[key]) return;
        seen.add(key);
        (manifest[key].imports ?? []).forEach(walk);
    };
    walk(entryKey);
    const root = dirname(manifestPath);
    const files = [...seen].map((key) => {
        const file = manifest[key].file;
        return { file, gzip: gzipSync(readFileSync(join(root, file)), { level: 9 }).length };
    });
    return { files, gzip: files.reduce((sum, f) => sum + f.gzip, 0) };
}

const browser = await chromium.launch({ headless: true, ...launchOptions() });
const out = {};
const cold = {};
for (const path of pages) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 } });
    // The VCL delivers x-magento-cache-debug only on a debug exchange.
    await ctx.setExtraHTTPHeaders({ 'X-Magento-Debug': '1' });
    const warm = await ctx.newPage();
    await warm.goto(base + path, { waitUntil: 'networkidle' });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
        window.__lcp = 0; window.__lcpEl = ''; window.__cls = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__lcp = e.startTime; window.__lcpEl = (e.element?.tagName ?? '') + ' ' + (e.url ?? '').split('/').pop().slice(0, 40); } }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    const resp = await page.goto(base + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    out[path] = await page.evaluate(([cache, origin]) => {
        const nav = performance.getEntriesByType('navigation')[0];
        const res = performance.getEntriesByType('resource');
        const by = {};
        for (const r of res) {
            const t = /\.css(\?|$)/.test(r.name) ? 'css' : /\.m?js(\?|$)/.test(r.name) ? 'js' : /\.(png|jpe?g|webp|avif|svg|gif)(\?|$)/.test(r.name) ? 'img' : /\.woff2?(\?|$)/.test(r.name) ? 'font' : 'xhr/other';
            by[t] = by[t] || { n: 0, kb: 0 }; by[t].n++; by[t].kb += Math.round((r.transferSize || 0) / 1024);
        }
        return { cache, ttfbMs: Math.round(nav.responseStart - nav.requestStart), htmlKB: Math.round(nav.transferSize / 1024), dclMs: Math.round(nav.domContentLoadedEventEnd), loadMs: Math.round(nav.loadEventEnd), lcpMs: Math.round(window.__lcp), lcpEl: window.__lcpEl.trim(), cls: +window.__cls.toFixed(3), requests: res.length + 1, thirdParty: res.filter((r) => !r.name.startsWith(origin)).length, by };
    }, [resp.headers()['x-magento-cache-debug'] ?? '', base]);
    await ctx.close();

    if (!extended) continue;
    // A fresh context has an empty HTTP cache: this is the visitor's first load.
    const coldCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 } });
    const first = await coldCtx.newPage();
    const coldResp = await first.goto(base + path, { waitUntil: 'networkidle' });
    await first.waitForTimeout(800);
    const html = coldResp ? await coldResp.text() : '';
    const timing = await first.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const js = performance.getEntriesByType('resource').filter((r) => /\.m?js(\?|$)/.test(r.name));
        return {
            documentBytes: nav.decodedBodySize,
            jsRequests: js.length,
            jsTransferKB: Math.round(js.reduce((sum, r) => sum + (r.transferSize || 0), 0) / 1024),
        };
    });
    // The navigation entry may report no decoded size (a redirect, a service worker): count the body then.
    if (!timing.documentBytes) timing.documentBytes = Buffer.byteLength(html, 'utf8');
    cold[path] = { ...timing, ...documentFacts(html) };
    await coldCtx.close();
}
await browser.close();

if (!extended) {
    console.log(JSON.stringify(out, null, 1));
    process.exit(0);
}

const failures = [];
const warnings = [];
for (const path of pages) {
    out[path].cold = cold[path];
    const role = roles.get(path);
    if (!role) continue;
    const jsLimit = JS_REQUEST_LIMITS[role];
    if (jsLimit !== undefined && cold[path].jsRequests > jsLimit) {
        failures.push(`${role} ${path}: ${cold[path].jsRequests} JavaScript requests on a first load, limit ${jsLimit}`);
    }
    const htmlLimit = HTML_BYTE_LIMITS[role];
    if (htmlLimit !== undefined && cold[path].documentBytes > htmlLimit) {
        (HTML_LIMITS_ENFORCED ? failures : warnings)
            .push(`${role} ${path}: document ${cold[path].documentBytes} bytes, limit ${htmlLimit}`);
    }
}
const result = { pages: out };
if (flags.manifest) {
    const entry = entryClosureGzip(flags.manifest);
    result.entry = { ...entry, limit: ENTRY_GZIP_LIMIT };
    if (entry.gzip > ENTRY_GZIP_LIMIT) failures.push(`entry closure ${entry.gzip} bytes gzip, limit ${ENTRY_GZIP_LIMIT}`);
}
result.warnings = warnings;
result.failures = failures;

console.log(JSON.stringify(result, null, 1));
if (flags.json) writeFileSync(flags.json, JSON.stringify(result, null, 1) + '\n');
warnings.forEach((line) => console.warn(`WARN ${line}`));
failures.forEach((line) => console.error(`FAIL ${line}`));
if (flags.assert && failures.length) process.exit(1);
