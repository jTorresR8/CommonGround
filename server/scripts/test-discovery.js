const assert = require('node:assert/strict');
const { rankCandidates } = require('../services/discovery');
const today = new Date('2026-10-10T12:00:00Z');
function person(id, changes = {}) {
  return {
    id: String(id),
    user_id: String(id),
    display_name: `Test ${id}`,
    mode: 'friends',
    is_active: 1,
    selectedSlugs: ['running', 'writing', 'movies'],
    details: {
      gender: 'man',
      birth_date: '2004-01-01',
      latitude: 29.65,
      longitude: -82.32,
      drinks: null,
      smokes: null,
    },
    settings: {
      gender_preference: 'everyone',
      min_age: 20,
      max_age: 25,
      max_distance_miles: 50,
      drinking_preference: 'any',
      smoking_preference: 'no',
      min_compatibility: 0,
    },
    ...changes,
  };
}
const viewer = person(1),
  candidate = person(2);
const score = (n) => () => ({ score: n, meaningfulPairs: 0 });
function run(candidates, n, options = {}) {
  return rankCandidates(viewer, candidates, score(n), { today, ...options });
}
assert.equal(run([candidate], 0).total, 1);
assert.equal(run([candidate], 49, { minimum: 50 }).total, 0);
assert.equal(run([candidate], 50, { minimum: 50 }).total, 1);
assert.equal(
  run([candidate], 20, { minimum: 60, overrides: ['running'] }).results[0]
    .includedBy,
  'interest_override',
);
const smoker = { ...candidate, details: { ...candidate.details, smokes: 1 } };
assert.equal(run([smoker], 100, { overrides: ['running'] }).total, 0);
const reverse = {
  ...candidate,
  settings: { ...candidate.settings, gender_preference: 'women' },
};
assert.equal(run([reverse], 100).total, 0);
assert.equal(
  run(
    [
      person(2, {
        settings: { ...candidate.settings, min_compatibility: 100 },
      }),
    ],
    20,
  ).total,
  1,
  'candidate slider is not a mutual filter',
);
assert.equal(
  run(
    [
      person(2, { user_id: '1' }),
      person(3, { mode: 'dating' }),
      person(4, { is_active: 0 }),
      person(5, { selectedSlugs: ['running', 'running', 'writing'] }),
    ],
    100,
  ).total,
  0,
);
assert.equal(
  run([person(2, { details: { ...candidate.details, gender: null } })], 100)
    .total,
  0,
);
assert.throws(() => run([candidate], 50, { minimum: 101 }));
assert.throws(() => run([candidate], 50, { overrides: ['not-selected'] }));
const page = run([person(3), person(2)], 50, { limit: 1 });
assert.equal(page.results[0].profileId, '2');
assert.equal(page.hasMore, true);
assert.equal(page.total, 2);
assert.equal(
  run([person(3), person(2)], 50, { limit: 1, offset: 1 }).results[0].profileId,
  '3',
);
const ordered = rankCandidates(
  viewer,
  [
    person(2, { selectedSlugs: ['low', 'a', 'b'] }),
    person(3, { selectedSlugs: ['high', 'a', 'b'] }),
  ],
  (a, b) => ({ score: b[0] === 'high' ? 90 : 20, meaningfulPairs: 1 }),
  { today, limit: 1 },
);
assert.equal(ordered.results[0].profileId, '3');
assert.equal(candidate.settings.min_compatibility, 0);
console.log(
  'Discovery checks passed: zero threshold, cutoff, override, hard filters, reciprocal preferences, completion, same account/mode, ranking, and pagination.',
);
