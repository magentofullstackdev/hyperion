// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The axe side of the accessibility gate (`pw-a11y.mjs`): the rule selection,
// the run inside the page, how a violation is classed and the baseline of
// known violations a run may be given.
//
// Rule selection: the rules carrying one of the five WCAG tags below, plus the
// best practices. A violation of a rule with a WCAG tag fails the run at any
// impact; a best practice is a warning. axe's default rule set is not used:
// whether a WCAG 2.2 rule is enabled by default must not decide the result
// (`target-size` is off by default and selected here by its tag).
//
// Baseline file (`--baseline=<file>`): a JSON array, or an object with an
// `entries` array, of known violations:
//   { "rule": "color-contrast", "page": "/women/tops-women.html", "target": ".price > span",
//     "state": "loaded", "viewport": "phone", "who": "guest", "store": "", "note": "why it stays" }
// `rule`, `page` and `target` are required; `state`, `viewport`, `who` and `store`
// narrow the entry when present. `page` is the path and query without the
// origin and without a leading store code segment; `target` is the node target
// axe reports, shadow and frame steps joined with ` >>> `. A node matched by an
// entry does not fail the run and is printed as known; an entry that matched
// nothing on a page the run scanned is reported, so the file only shrinks.

/** The WCAG tags of the rule selection: a violation of a rule with one of them fails the run. */
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
/** The tags the run selects: the WCAG rules and the best practices (warnings). */
export const RUN_TAGS = [...WCAG_TAGS, 'best-practice'];

/** Whether a rule with these tags fails the run. */
export const isWcagRule = (tags) => (tags ?? []).some((tag) => WCAG_TAGS.includes(tag));

/** The node target axe reports (frames and shadow roots as nested steps), as one string. */
export function targetString(target) {
    if (!Array.isArray(target)) return String(target);
    return target.map((step) => (Array.isArray(step) ? step.join(' >>> ') : String(step))).join(' >>> ');
}

/**
 * Runs axe in the page; pass it to `page.evaluate()` with `{ tags, enable, disable }`: `enable` turns on
 * rules outside the tag selection, `disable` turns off rules that cannot judge the page in its mode. Only
 * ids axe knows may be passed (an unknown id makes axe throw).
 */
export async function runAxeInPage({ tags, enable, disable }) {
    const rules = {};
    for (const id of enable) rules[id] = { enabled: true };
    for (const id of disable) rules[id] = { enabled: false };
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'], rules });
    return result.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        tags: v.tags,
        help: v.help,
        nodes: v.nodes.map((n) => ({ target: n.target, html: String(n.html).slice(0, 600), failureSummary: n.failureSummary })),
    }));
}

/** The rules axe knows, with their tags; pass it to `page.evaluate()`. */
export function axeRulesInPage() {
    return { version: window.axe.version, rules: window.axe.getRules().map((r) => ({ id: r.ruleId, tags: r.tags })) };
}

/**
 * The key of a page: path and query of the address, without the origin, the hash and a leading segment that
 * is one of the store codes (an install with `web/url/use_store` on prints `/en_us/...`, one without it
 * prints `/...`: both give the same key).
 *
 * @param {string} address absolute address or path
 * @param {Set<string>} storeCodes
 */
export function pageKey(address, storeCodes = new Set()) {
    let rest = String(address);
    const origin = rest.match(/^https?:\/\/[^/?#]+/);
    if (origin) rest = rest.slice(origin[0].length);
    rest = rest.replace(/#.*$/, '');
    const cut = rest.search(/[?]/);
    const pathname = cut === -1 ? rest : rest.slice(0, cut);
    const query = cut === -1 ? '' : rest.slice(cut);
    const segments = pathname.split('/');
    if (segments.length >= 2 && storeCodes.has(segments[1])) segments.splice(1, 1);
    let joined = segments.join('/');
    if (!joined.startsWith('/')) joined = '/' + joined;
    return joined + query;
}

const NARROWING = ['state', 'viewport', 'who', 'store'];

/**
 * Reads a baseline file. Throws with a readable message when the file is not a list of entries with a rule,
 * a page and a target.
 *
 * @param {string} text the file content
 */
export function parseBaseline(text) {
    let data;
    try {
        data = JSON.parse(text);
    } catch (e) {
        throw new Error(`the baseline is not JSON: ${e.message}`, { cause: e });
    }
    const entries = Array.isArray(data) ? data : data?.entries;
    if (!Array.isArray(entries)) throw new Error('the baseline must be an array of entries or an object with an "entries" array');
    entries.forEach((entry, index) => {
        for (const field of ['rule', 'page', 'target']) {
            if (typeof entry?.[field] !== 'string' || entry[field] === '') throw new Error(`baseline entry ${index}: "${field}" is required`);
        }
    });
    return entries.map((entry) => ({ ...entry, hits: 0 }));
}

/**
 * The baseline of a run: matches violation nodes against the entries and reports the entries that no longer
 * occur. Without entries nothing is forgiven.
 *
 * @param {Array<object>} entries from parseBaseline()
 * @param {() => Set<string>} storeCodes the store codes the run has learned so far
 */
export function createBaseline(entries, storeCodes) {
    const scanned = [];
    const sameScan = (entry, scan) => pageKey(entry.page, storeCodes()) === scan.page && NARROWING.every((field) => entry[field] === undefined || entry[field] === scan[field]);
    return {
        size: entries.length,
        /** Records a scan of the run (`{ page, state, viewport, who, store }`, `page` already a key). */
        scanned(scan) {
            scanned.push(scan);
        },
        /** The entry that forgives this node of this rule on this scan, or null. */
        match(scan, rule, target) {
            const entry = entries.find((e) => e.rule === rule && e.target === target && sameScan(e, scan));
            if (entry) entry.hits++;
            return entry ?? null;
        },
        /** Entries that matched nothing on a scan this run made, and how many entries no scan of the run could judge. */
        report() {
            const judged = entries.filter((entry) => scanned.some((scan) => sameScan(entry, scan)));
            return { stale: judged.filter((entry) => entry.hits === 0), unjudged: entries.length - judged.length };
        },
    };
}

/**
 * A color `[r, g, b, a]` (0-255, alpha 0-1) laid over an opaque `[r, g, b]` background: the opaque color the eye
 * sees.
 */
export function compositeOver(color, background) {
    const a = color[3] ?? 1;
    return [0, 1, 2].map((i) => Math.round(color[i] * a + background[i] * (1 - a)));
}

/** The opaque color of a stack of backgrounds listed from the nearest to the farthest, over white. */
export function flattenBackgrounds(stack) {
    let color = [255, 255, 255];
    for (const layer of [...stack].reverse()) color = compositeOver(layer, color);
    return color;
}

/** The WCAG relative luminance of an opaque `[r, g, b]` color. */
export function relativeLuminance([r, g, b]) {
    const channel = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** The WCAG contrast ratio of two opaque `[r, g, b]` colors, rounded to two decimals. */
export function contrastRatio(a, b) {
    const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}
