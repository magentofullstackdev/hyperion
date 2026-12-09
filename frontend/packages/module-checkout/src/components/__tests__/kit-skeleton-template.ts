// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Test helpers around the placeholders that
 * `HyperionCheckout/view/frontend/templates/checkout.phtml` prints for the
 * lazy parts of the checkout: the shipping kits under the shipping methods,
 * the delivery mode control, the pickup panel, the summary lines of the
 * shipping extensions.
 *
 * `renderTemplateBlock(start, scope)` reads the template as text and runs
 * the block that starts with the PHP tag `start` (an `if` or a `for`, to its
 * matching end) with the variables of `scope`, through a small interpreter
 * of the PHP these blocks use (if / elseif / else, for, foreach with or
 * without a key, echo of `$escaper->escapeHtml()` and `__()`). Anything else
 * in the block makes it throw, so a change of the template's shape is
 * noticed. `renderKitSkeleton(rows)` runs the block of the kits
 * (`<?php if ($shippingKitRows !== []): ?>`) for records of
 * `CheckoutSkeleton::getShippingKitRows()`.
 *
 * `boxes(root)` lists the boxes under `root` in document order, each with
 * the facts that decide its height or its margin, read from the classes of
 * either side: the checkout's own classes (`hc-field`, `hc-label`,
 * `hc-input`, `hc-select`, `hc-hint`, `hc-error`, `hc-field-row`, defined in
 * `styles/tailwind.css`), the utilities and the element type. A text leaf
 * (an unstyled span or link, a span in transparent ink, a pulsing bar) is
 * folded into its parent as `text`; a visually hidden element (`sr-only`)
 * takes no box and is left out, and so does the content of a closed
 * `details` but its summary. With `edges` the padding and the border of
 * a box without a fixed height count too.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CHECKOUT_TEMPLATE = resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../../../app/code/Magentofullstackdev/HyperionCheckout/view/frontend/templates/checkout.phtml',
);

export type KitRow =
    | { id: string; kit: 'delivery-note'; label: string; leaveSafe: boolean }
    | { id: string; kit: 'delivery-date'; slots: string[]; slotPicker: 'radios' | 'select' };

type Scope = Record<string, unknown>;

type Node =
    | { type: 'text'; html: string }
    | { type: 'echo'; expr: string }
    | { type: 'if'; branches: Array<{ cond: string | null; body: Node[] }> }
    | { type: 'for'; variable: string; count: string; body: Node[] }
    | { type: 'foreach'; list: string; key: string | null; variable: string; body: Node[] };

const BLOCK_START = '<?php if ($shippingKitRows !== []): ?>';

/** The block of the template that starts with the tag `start`, to its matching `endif` or `endfor`. */
export function templateBlock(start: string, source = readFileSync(CHECKOUT_TEMPLATE, 'utf8')): string {
    const at = source.indexOf(start);
    if (at < 0) throw new Error(`checkout.phtml has no block that starts with ${start}`);
    if (source.indexOf(start, at + 1) >= 0) throw new Error(`checkout.phtml has two blocks that start with ${start}`);
    const kind = /^<\?php\s+(if|for)\b/.exec(start)?.[1];
    if (kind === undefined) throw new Error(`${start} opens no block`);
    const tags = kind === 'if' ? /<\?php\s+(if|endif)\b/g : /<\?php\s+(for|endfor)\b/g;
    tags.lastIndex = at;
    let depth = 0;
    for (let match = tags.exec(source); match !== null; match = tags.exec(source)) {
        depth += match[1] === kind ? 1 : -1;
        if (depth === 0) return source.slice(at, source.indexOf('?>', match.index) + 2);
    }
    throw new Error(`the block that starts with ${start} is not closed`);
}

/** The block of the template that prints the placeholders of the kits, from its `if` to the matching `endif`. */
export function kitSkeletonSource(source?: string): string {
    return templateBlock(BLOCK_START, source);
}

function parse(source: string): Node[] {
    const root: Node[] = [];
    const stack: Array<{ node: Node | null; body: Node[] }> = [{ node: null, body: root }];
    const top = (): { node: Node | null; body: Node[] } => stack[stack.length - 1]!;
    for (const token of source.split(/(<\?(?:php|=)[\s\S]*?\?>)/)) {
        if (token === '') continue;
        if (token.startsWith('<?=')) {
            top().body.push({ type: 'echo', expr: token.slice(3, -2).trim() });
            continue;
        }
        if (!token.startsWith('<?php')) {
            top().body.push({ type: 'text', html: token });
            continue;
        }
        const code = token.slice(5, -2).trim();
        let m: RegExpExecArray | null;
        if (/^\/\*[\s\S]*\*\/$/.test(code)) continue;
        if ((m = /^if \(([\s\S]+)\):$/.exec(code)) !== null) {
            const node: Node = { type: 'if', branches: [{ cond: m[1]!, body: [] }] };
            top().body.push(node);
            stack.push({ node, body: node.branches[0]!.body });
        } else if ((m = /^elseif \(([\s\S]+)\):$/.exec(code)) !== null || code === 'else:') {
            stack.pop();
            const node = top().body[top().body.length - 1];
            if (node?.type !== 'if') throw new Error(`"${code}" without an if`);
            const branch = { cond: m ? m[1]! : null, body: [] as Node[] };
            node.branches.push(branch);
            stack.push({ node, body: branch.body });
        } else if ((m = /^for \(\$(\w+) = 0; \$\1 < ([\s\S]+); \$\1\+\+\):$/.exec(code)) !== null) {
            const node: Node = { type: 'for', variable: m[1]!, count: m[2]!, body: [] };
            top().body.push(node);
            stack.push({ node, body: node.body });
        } else if ((m = /^foreach \(([\s\S]+) as (?:\$(\w+) => )?\$(\w+)\):$/.exec(code)) !== null) {
            const node: Node = { type: 'foreach', list: m[1]!, key: m[2] ?? null, variable: m[3]!, body: [] };
            top().body.push(node);
            stack.push({ node, body: node.body });
        } else if (code === 'endif;' || code === 'endfor;' || code === 'endforeach;') {
            const closed = stack.pop()?.node;
            const wanted = { 'endif;': 'if', 'endfor;': 'for', 'endforeach;': 'foreach' }[code];
            if (closed?.type !== wanted) throw new Error(`"${code}" closes ${closed?.type ?? 'nothing'}`);
        } else {
            throw new Error(`the block holds PHP this helper does not read: ${code}`);
        }
    }
    if (stack.length !== 1) throw new Error('the block is not closed');
    return root;
}

const escapeHtml = (value: unknown): string => String(value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A PHP expression of the block as JavaScript: variables from the scope, `->` as a member access, `X !== []` as a length test. */
function evaluate(expr: string, scope: Scope): unknown {
    const js = expr
        .replace(/\$escaper->escapeHtml(?:Attr)?\(/g, 'esc(')
        .replace(/->/g, '.')
        .replace(/\s*(!==|===)\s*\[\]/g, (_m, op: string) => (op === '!==' ? '.length !== 0' : '.length === 0'))
        .replace(/\$(\w+)/g, 's.$1');
    return new Function('s', 'esc', '__', `return (${js});`)(scope, escapeHtml, (phrase: string) => phrase);
}

function run(nodes: Node[], scope: Scope): string {
    let out = '';
    for (const node of nodes) {
        if (node.type === 'text') out += node.html;
        else if (node.type === 'echo') out += String(evaluate(node.expr, scope));
        else if (node.type === 'if') {
            const branch = node.branches.find((b) => b.cond === null || Boolean(evaluate(b.cond, scope)));
            if (branch) out += run(branch.body, scope);
        } else if (node.type === 'for') {
            const count = Number(evaluate(node.count, scope));
            for (let i = 0; i < count; i += 1) out += run(node.body, { ...scope, [node.variable]: i });
        } else {
            const list = evaluate(node.list, scope) as unknown[];
            list.forEach((item, index) => {
                out += run(node.body, { ...scope, ...(node.key !== null ? { [node.key]: index } : {}), [node.variable]: item });
            });
        }
    }
    return out;
}

/** The HTML the block that starts with `start` prints with the variables of `scope`. */
export function templateBlockHtml(start: string, scope: Scope, source?: string): string {
    return run(parse(templateBlock(start, source)), scope);
}

/** What the block that starts with `start` prints with the variables of `scope`, parsed into a holder `div`. */
export function renderTemplateBlock(start: string, scope: Scope, source?: string): HTMLElement {
    const holder = document.createElement('div');
    holder.innerHTML = templateBlockHtml(start, scope, source);
    return holder;
}

/** The HTML the template prints for `rows` (empty for no record). */
export function kitSkeletonHtml(rows: readonly KitRow[], source?: string): string {
    return templateBlockHtml(BLOCK_START, { shippingKitRows: rows }, source);
}

/** The placeholder part the template prints for `rows`, parsed; null for no record. */
export function renderKitSkeleton(rows: readonly KitRow[], source?: string): HTMLElement | null {
    const holder = document.createElement('div');
    holder.innerHTML = kitSkeletonHtml(rows, source);
    return holder.querySelector<HTMLElement>('[data-hyperion-skeleton-part="shipping-extensions"]');
}

/** The facts of the checkout's own field classes, as `styles/tailwind.css` defines them. */
function checkoutClassFacts(el: Element, cls: string): Record<string, string> | null {
    switch (cls) {
        case 'hc-field':
            return { display: 'block' };
        case 'hc-label':
            return { display: 'block', minH: '20', font: '14/20', weight: '500' };
        case 'hc-select':
        case 'hc-input': {
            if (el.localName !== 'textarea') return { display: 'block', mt: '6', h: '42' };
            // height: auto, min-height 5rem: the rows of 1.5rem, 0.5rem padding top and bottom, a 1px border.
            const rows = Number(el.getAttribute('rows') ?? '2');
            return { display: 'block', mt: '6', h: String(Math.max(80, rows * 24 + 16 + 2)) };
        }
        case 'hc-hint':
        case 'hc-error':
            return { minH: '20', mt: '4', font: '14/20' };
        case 'hc-field-row':
            // One column, 1rem apart; `hc-field-row-3` gives three from 768px.
            return { display: 'grid', gap: '16', cols: '1' };
        case 'hc-field-row-2':
            return { mdCols: '2' };
        case 'hc-field-row-3':
            return { mdCols: '3' };
        default:
            return null;
    }
}

const SPACING = /^(mt|mb|h|min-h|w|space-y|gap)-(?:\[([\d.]+)rem\]|([\d.]+))$/;
const SPACING_KEY: Record<string, string> = { mt: 'mt', mb: 'mb', h: 'h', 'min-h': 'minH', w: 'w', 'space-y': 'spaceY', gap: 'gap' };
/** Padding and border utilities, for `edges`. */
const EDGE = /^(p|px|py|pt|pb|ps|pe)-([\d.]+)$/;
const BORDER = /^border(?:-([0-9]))?$/;
const COLUMNS = /^(md:)?grid-cols-(\d+)$/;
/**
 * The utility of a box that lays out no box of its own, built at run time:
 * the checkout's stylesheet scans these files and has no use for it.
 */
export const NO_BOX = ['con', 'tents'].join('');
const DISPLAY = new Set(['block', 'flex', 'inline-flex', NO_BOX, 'grid', 'inline-block']);
const FONT: Record<string, string> = { 'text-xs': '12/16', 'text-sm': '14/20', 'text-base': '16/24' };
const WEIGHT: Record<string, string> = { 'font-medium': '500', 'font-semibold': '600', 'font-bold': '700' };
const BLOCK_TAGS = new Set(['div', 'p', 'fieldset', 'legend', 'section', 'ul', 'li', 'details']);

export interface BoxOptions {
    /** Count the padding and the border of a box without a fixed height. */
    readonly edges?: boolean;
}

/** The facts a box's classes and type give it. */
export function boxFacts(el: Element, options: BoxOptions = {}): Record<string, string> {
    const facts: Record<string, string> = {};
    if (BLOCK_TAGS.has(el.localName)) facts.display = 'block';
    const edges: Record<string, string> = {};
    for (const cls of el.classList) {
        const own = checkoutClassFacts(el, cls);
        if (own !== null) {
            Object.assign(facts, own);
            continue;
        }
        const spacing = SPACING.exec(cls);
        const edge = EDGE.exec(cls);
        const border = BORDER.exec(cls);
        const columns = COLUMNS.exec(cls);
        if (spacing !== null) {
            const px = spacing[2] !== undefined ? Number(spacing[2]) * 16 : Number(spacing[3]) * 4;
            facts[SPACING_KEY[spacing[1]!]!] = String(px);
        } else if (edge !== null) {
            if (Number(edge[2]) !== 0) edges[edge[1]!] = String(Number(edge[2]) * 4);
        } else if (border !== null) {
            if (border[1] !== '0') edges.border = border[1] ?? '1';
        } else if (columns !== null) {
            facts[columns[1] ? 'mdCols' : 'cols'] = columns[2]!;
        } else if (cls === 'flex-wrap') {
            facts.wrap = 'yes';
        } else if (DISPLAY.has(cls)) {
            facts.display = cls;
        } else if (cls in FONT) {
            facts.font = FONT[cls]!;
        } else if (cls in WEIGHT) {
            facts.weight = WEIGHT[cls]!;
        } else if (cls === 'items-center') {
            facts.align = 'center';
        } else if (cls === 'shrink-0') {
            facts.shrink = '0';
        }
    }
    // A grid without a column count lays its children out in one implicit column.
    if (facts.display === 'grid' && facts.cols === undefined) facts.cols = '1';
    // A fixed height is a border box: its padding and border change nothing.
    if (options.edges === true && facts.h === undefined) Object.assign(facts, edges);
    return facts;
}

/** A leaf that only stands for a line of text: an unstyled span or link, a span in transparent ink, a pulsing bar. */
function isTextLeaf(el: Element): boolean {
    // A visually hidden child (the "opens in a new tab" of a link) takes no box.
    if ((el.localName !== 'span' && el.localName !== 'a') || [...el.children].some((child) => !child.classList.contains('sr-only'))) return false;
    if (el.classList.contains('animate-pulse')) return true;
    return Object.keys(boxFacts(el)).length === 0;
}

export interface Box {
    readonly depth: number;
    readonly facts: string;
}

/** The boxes under `root` (not `root` itself), in document order. */
export function boxes(root: Element, options: BoxOptions = {}): Box[] {
    const out: Box[] = [];
    const walk = (parent: Element, depth: number, parentFacts: Record<string, string>): void => {
        for (const el of parent.children) {
            if (isTextLeaf(el) || el.classList.contains('sr-only')) continue;
            // The options of a select lay out no box in the page.
            if (parent.localName === 'select') continue;
            // A closed `details` lays out its summary only.
            if (parent.localName === 'details' && !parent.hasAttribute('open') && el.localName !== 'summary') continue;
            const facts = boxFacts(el, options);
            const children = [...el.children];
            const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '')
                || children.some(isTextLeaf);
            if (hasText) facts.text = 'yes';
            // A flex item is blockified: its own display does not matter.
            if (parentFacts.display === 'flex' || parentFacts.display === 'inline-flex') delete facts.display;
            // A box that holds one line of text and nothing else is as high as the line, block or flex.
            if (hasText && children.every(isTextLeaf) && (facts.display === 'block' || facts.display === 'flex')) {
                delete facts.display;
                delete facts.align;
            }
            out.push({ depth, facts: Object.entries(facts).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}:${v}`).join(' ') });
            walk(el, depth + 1, boxFacts(el, options));
        }
    };
    walk(root, 0, boxFacts(root, options));
    return out;
}
