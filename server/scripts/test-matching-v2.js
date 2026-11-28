const assert = require('node:assert/strict');
const { createMatcher } = require('../services/matching-v2');
const rows = [
  { slug: 'movies', level: 'category', parents: [] },
  { slug: 'horror', level: 'grouping', parents: ['movies'] },
  { slug: 'comedy', level: 'grouping', parents: ['movies'] },
];
for (const [slug, parent] of [
  ['h1', 'horror'],
  ['h2', 'horror'],
  ['c1', 'comedy'],
])
  rows.push({ slug, level: 'specific', parents: [parent] });
for (let i = 0; i < 50; i++)
  rows.push({ slug: `x${i}`, level: 'specific', parents: [] });
for (const slug of ['h3', 'h4', 'h5', 'h6'])
  rows.push({ slug, level: 'specific', parents: ['horror'] });
const compare = createMatcher(rows),
  seq = (start, n) => Array.from({ length: n }, (_, i) => `x${start + i}`);
const cases = [
  ['Identical three', seq(0, 3), seq(0, 3), 100],
  ['Same genre', ['h1'], ['h2'], 70],
  ['Broad movies only', ['h1'], ['c1'], 15],
  ['3 shared, 2 extra', seq(0, 3), seq(0, 5), 92],
  ['3 shared out of 20', seq(0, 3), seq(0, 20), 76],
  ['1 shared, 20 each', seq(0, 20), ['x0', ...seq(20, 19)], 16],
  ['3 of 3 shared with 9', seq(0, 3), seq(0, 9), 84],
  ['2 of 3 shared with 9', seq(0, 3), [...seq(0, 2), ...seq(10, 7)], 63],
  ['1 of 3 shared with 9', seq(0, 3), ['x0', ...seq(10, 8)], 40],
  ['Equal-size half overlap', seq(0, 6), [...seq(0, 3), ...seq(10, 3)], 60],
  ['3 related pairs with 9', ['h1', 'h2', 'h3'], ['h4', 'h5', 'h6', ...seq(0, 6)], 59],
  ['No overlap', seq(0, 3), seq(20, 3), 0],
  ['Interest order', ['x2', 'x0', 'x1'], ['x0', 'x1', 'x2'], 100],
];
for (const [label, a, b, expected] of cases) {
  assert.equal(compare(a, b).score, expected, label);
  assert.equal(compare(a, b).score, compare(b, a).score, label + ' symmetry');
  assert.equal(compare([...a, ...a], b).score, expected, label + ' duplicates');
}
assert.equal(compare([], []).score, 0);
assert.equal(compare(['h1'], ['h1', 'h2']).meaningfulPairs, 1);
assert.throws(() => compare(['missing'], ['h1']));
assert.throws(() =>
  createMatcher([{ slug: 'cycle', level: 'category', parents: ['cycle'] }]),
);
console.table(
  cases.map(([label, a, b]) => ({
    scenario: label,
    score: compare(a, b).score,
  })),
);
console.log('V2 scorer checks passed.');

// Regression: equal-weight assignments must not make score(A,B) differ from score(B,A).
let state = 42;
const random = () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const variedRows = [
  { slug: 'cat', level: 'category', parents: [] },
  ...Array.from({ length: 4 }, (_, i) => ({
    slug: `g${i}`,
    level: 'grouping',
    parents: ['cat'],
  })),
  ...Array.from({ length: 15 }, (_, i) => ({
    slug: `i${i}`,
    level: 'specific',
    parents: Array.from({ length: 4 }, (_, j) => `g${j}`).filter(
      () => random() < 0.35,
    ),
  })),
];
const variedCompare = createMatcher(variedRows);
for (let i = 0; i < 2000; i++) {
  const first = variedRows.filter(() => random() < 0.3).map((row) => row.slug);
  const second = variedRows.filter(() => random() < 0.3).map((row) => row.slug);
  const forward = variedCompare(first, second),
    reverse = variedCompare(second, first);
  assert.equal(forward.score, reverse.score);
  assert.ok(forward.score >= 0 && forward.score <= 100);
  assert.ok(
    forward.pairs.every(
      (pair) => first.includes(pair.first) && second.includes(pair.second),
    ),
  );
}
console.log('2,000 seeded symmetry and score-bound checks passed.');
