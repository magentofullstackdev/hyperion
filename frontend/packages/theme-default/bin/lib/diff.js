// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** A unified diff of two texts, without a dependency on git or diff. */

const CONTEXT = 3;

/** The lines of a text; a last line without a line feed is marked, as `diff -u` does. */
function toLines(text) {
    if (text === '') return [];
    const lines = text.split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    else lines[lines.length - 1] += '\n\\ No newline at end of file';
    return lines;
}

/** The edit script as `[sign, line]` pairs: a longest common subsequence between the common head and tail. */
function editScript(a, b) {
    let head = 0;
    while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
    let tail = 0;
    while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1;

    const x = a.slice(head, a.length - tail);
    const y = b.slice(head, b.length - tail);
    const width = y.length + 1;
    const lengths = new Uint32Array((x.length + 1) * width);
    for (let i = x.length - 1; i >= 0; i -= 1) {
        for (let j = y.length - 1; j >= 0; j -= 1) {
            lengths[i * width + j] = x[i] === y[j]
                ? lengths[(i + 1) * width + j + 1] + 1
                : Math.max(lengths[(i + 1) * width + j], lengths[i * width + j + 1]);
        }
    }

    const script = a.slice(0, head).map((line) => [' ', line]);
    let i = 0;
    let j = 0;
    while (i < x.length || j < y.length) {
        if (i < x.length && j < y.length && x[i] === y[j]) {
            script.push([' ', x[i]]);
            i += 1;
            j += 1;
        } else if (i < x.length && (j === y.length || lengths[(i + 1) * width + j] >= lengths[i * width + j + 1])) {
            script.push(['-', x[i]]);
            i += 1;
        } else {
            script.push(['+', y[j]]);
            j += 1;
        }
    }
    return script.concat(a.slice(a.length - tail).map((line) => [' ', line]));
}

const range = (start, count) => {
    const first = count === 0 ? start : start + 1;
    return count === 1 ? `${first}` : `${first},${count}`;
};

/**
 * @param {string} before
 * @param {string} after
 * @param {{from: string, to: string}} labels
 * @returns {string} the diff, empty when the texts are equal
 */
export function unifiedDiff(before, after, { from, to }) {
    if (before === after) return '';
    const script = editScript(toLines(before), toLines(after));

    const hunks = [];
    script.forEach(([sign], index) => {
        if (sign === ' ') return;
        const last = hunks[hunks.length - 1];
        if (last && index - last.end <= CONTEXT * 2) last.end = index;
        else hunks.push({ start: index, end: index });
    });

    const output = [`--- ${from}`, `+++ ${to}`];
    let position = 0;
    let oldLine = 0;
    let newLine = 0;
    const advance = (limit) => {
        for (; position < limit; position += 1) {
            if (script[position][0] !== '+') oldLine += 1;
            if (script[position][0] !== '-') newLine += 1;
        }
    };
    for (const { start, end } of hunks) {
        const first = Math.max(0, start - CONTEXT);
        const rows = script.slice(first, end + CONTEXT + 1);
        advance(first);
        const oldCount = rows.filter(([sign]) => sign !== '+').length;
        const newCount = rows.filter(([sign]) => sign !== '-').length;
        output.push(`@@ -${range(oldLine, oldCount)} +${range(newLine, newCount)} @@`, ...rows.map(([sign, line]) => sign + line));
    }
    return `${output.join('\n')}\n`;
}
