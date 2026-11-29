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
// Profiles deemed inactive shouldn't be able to discover matches
assert.throws(() =>
    rankCandidates(
        person(1, { is_active: 0 }),
        [candidate],
         score(100),
        { today }
    )
);
// Profiles must have at least 3 interests selected before they can discover matches
assert.throws(() =>
    rankCandidates(
        person(1, { selectedSlugs: ['running', 'movies'] }),
        [candidate],
        score(100),
        { today }
    )
);
// Profiles must have discovery settings chosen before they can discover matches
assert.throws(() =>
    rankCandidates(
        person(1, { settings: null }),
        [candidate],
        score(100),
        { today }
    )
);

// Pages with size 0 will be rejected
assert.throws(
    () => rankCandidates(viewer, [candidate], score(100), { today, limit: 0 }),
    /Invalid page size or offset./
);
// Pages with size > 100 will be rejected
assert.throws(
    () => rankCandidates(viewer, [candidate], score(100), { today, limit: 101 }),
    /Invalid page size or offset./
);
// Negative offsets will be rejected
assert.throws(
    () => rankCandidates(viewer, [candidate], score(100), { today, offset: -1 }),
    /Invalid page size or offset./
);
// Fractional offsets will be rejected
assert.throws(
    () => rankCandidates(viewer, [candidate], score(100), { today, offset: 1.5 }),
    /Invalid page size or offset./
);
// Page size of 100 should be accepted
assert.doesNotThrow(
    () => rankCandidates(viewer, [candidate], score(100), { today, limit: 100 }),
);
// An offset beyond the available results should return an empty page
assert.deepEqual(
    rankCandidates(viewer, [candidate], score(100), { today, offset: 1000 }).results,
    []
);
// Study Buddy results need a shared course even when interests match.
const studyViewer = person(10, { mode: 'study_buddy', courseIds: ['101'] });
const sameCourse = person(11, { mode: 'study_buddy', courseIds: ['101', '102'] });
const otherCourse = person(12, { mode: 'study_buddy', courseIds: ['102'] });
assert.throws(
  () => rankCandidates({ ...studyViewer, courseIds: [] }, [sameCourse], score(100), { today }),
  /Add at least one course/,
);
const studyResults = rankCandidates(studyViewer, [otherCourse, sameCourse], score(100), {
  today,
  overrides: ['running'],
});
assert.deepEqual(studyResults.results.map(result => result.profileId), ['11']);
console.log('Study Buddy checks passed: a course is required and only classmates appear.');
