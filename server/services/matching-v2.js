// Current scoring baseline. See docs/matching.md for the formula and limitations.
// Catalog rows: {slug, level: category|grouping|specific, parents: [slug]}.
function createMatcher(rows) {
  const catalog = new Map(rows.map((r) => [r.slug, r]));
  if (catalog.size !== rows.length) throw Error('Duplicate catalog slug');
  const cache = new Map(),
    visiting = new Set();
  function ancestors(slug) {
    if (visiting.has(slug)) throw Error(`Cycle at ${slug}`);
    if (cache.has(slug)) return cache.get(slug);
    const row = catalog.get(slug);
    if (!row || !['category', 'grouping', 'specific'].includes(row.level))
      throw Error(`Invalid catalog entry ${slug}`);
    visiting.add(slug);
    const result = new Set([slug]);
    for (const parent of row.parents)
      for (const ancestor of ancestors(parent)) result.add(ancestor);
    visiting.delete(slug);
    cache.set(slug, result);
    return result;
  }
  rows.forEach((r) => ancestors(r.slug));
  function similarity(a, b) {
    if (a === b) return 1;
    const aa = ancestors(a),
      bb = ancestors(b);
    const groupsA = new Set(
      [...aa].filter((x) => catalog.get(x).level === 'grouping'),
    );
    const groupsB = new Set(
      [...bb].filter((x) => catalog.get(x).level === 'grouping'),
    );
    const shared = [...groupsA].filter((x) => groupsB.has(x)).length;
    if (shared)
      return 0.15 + (0.55 * shared) / new Set([...groupsA, ...groupsB]).size;
    if ([...aa].some((x) => bb.has(x) && catalog.get(x).level === 'category'))
      return 0.15;
    return 0;
  }
  return function compare(first, second) {
    const firstSelections = [...new Set(first)].sort();
    const secondSelections = [...new Set(second)].sort();
    // Equal-weight assignments can contain different pair counts. Canonicalize
    // the matrix orientation so reversing the profiles cannot change the score.
    const swapped =
      JSON.stringify(firstSelections) > JSON.stringify(secondSelections);
    const a = swapped ? secondSelections : firstSelections;
    const b = swapped ? firstSelections : secondSelections;
    [...a, ...b].forEach(ancestors);
    if (!a.length || !b.length)
      return { score: 0, meaningfulPairs: 0, coverage: 0, pairs: [] };
    const n = Math.max(a.length, b.length);
    const weights = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) =>
        i < a.length && j < b.length ? similarity(a[i], b[j]) : 0,
      ),
    );
    // Hungarian assignment: maximum total similarity, one counterpart per selection.
    const u = Array(n + 1).fill(0),
      v = Array(n + 1).fill(0),
      p = Array(n + 1).fill(0),
      way = Array(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i;
      let j0 = 0;
      const min = Array(n + 1).fill(Infinity),
        used = Array(n + 1).fill(false);
      do {
        used[j0] = true;
        const i0 = p[j0];
        let delta = Infinity,
          j1 = 0;
        for (let j = 1; j <= n; j++)
          if (!used[j]) {
            const cur = 1 - weights[i0 - 1][j - 1] - u[i0] - v[j];
            if (cur < min[j]) {
              min[j] = cur;
              way[j] = j0;
            }
            if (min[j] < delta) {
              delta = min[j];
              j1 = j;
            }
          }
        for (let j = 0; j <= n; j++) {
          if (used[j]) {
            u[p[j]] += delta;
            v[j] -= delta;
          } else min[j] -= delta;
        }
        j0 = j1;
      } while (p[j0] !== 0);
      do {
        const j1 = way[j0];
        p[j0] = p[j1];
        j0 = j1;
      } while (j0 !== 0);
    }
    const pairs = [];
    for (let j = 1; j <= n; j++) {
      const i = p[j] - 1;
      if (i < a.length && j <= b.length && weights[i][j - 1] > 0)
        pairs.push({
          first: a[i],
          second: b[j - 1],
          similarity: weights[i][j - 1],
        });
    }
    // Broad-only pairs are reported, but do not increase meaningful coverage.
    const meaningful = pairs.filter((x) => x.similarity > 0.15);
    const balancedCoverage =
      (2 * meaningful.length) / (a.length + b.length);
    const smallerProfileOverlap =
      meaningful.length / Math.min(a.length, b.length);
    // Reward overlap with the smaller profile while retaining a size penalty.
    const coverage = 0.6 * smallerProfileOverlap + 0.4 * balancedCoverage;
    const strength = meaningful.length
      ? meaningful.reduce((sum, x) => sum + x.similarity, 0) / meaningful.length
      : 0;
    // Coverage discounts matches supported by only a small part of the selections.
    const raw = meaningful.length
      ? strength * (0.7 + 0.3 * coverage) * Math.sqrt(coverage)
      : (0.15 * 2 * pairs.length) / (a.length + b.length);
    const identical = a.length === b.length && a.every((x, i) => x === b[i]);
    return {
      score: identical ? 100 : Math.min(99, Math.round(raw * 100)),
      meaningfulPairs: meaningful.length,
      coverage,
      pairs: swapped
        ? pairs.map((pair) => ({
            first: pair.second,
            second: pair.first,
            similarity: pair.similarity,
          }))
        : pairs,
    };
  };
}
module.exports = { createMatcher };
