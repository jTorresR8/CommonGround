const assert = require('node:assert/strict');
const { checkMutualPreferences } = require('../services/eligibility');

const today = new Date('2026-10-10T12:00:00Z');

function makeProfile(details = {}, settings = {}) {
  return {
    details: {
      birth_date: '2004-06-15',
      gender: 'man',
      latitude: 29.65,
      longitude: -82.32,
      drinks: null,
      smokes: null,
      ...details,
    },
    settings: {
      gender_preference: 'everyone',
      min_age: null,
      max_age: null,
      max_distance_miles: null,
      drinking_preference: 'any',
      smoking_preference: 'any',
      ...settings,
    },
  };
}

function compare(first, second) {
  return checkMutualPreferences(first, second, today);
}

// No restrictions.
assert.equal(compare(makeProfile(), makeProfile()).eligible, true);

// Undisclosed smoking passes a no-smoking filter.
const noSmoking = makeProfile({}, { smoking_preference: 'no' });
assert.equal(compare(noSmoking, makeProfile()).eligible, true);

// A disclosed smoker fails that filter.
assert.equal(compare(noSmoking, makeProfile({ smokes: true })).eligible, false);
console.log(
  'PASS ID3: No-smoking preference with a smoking candidate returned eligible: false; expected false.',
);


// The candidate's preferences also apply.
assert.equal(compare(makeProfile({ smokes: true }), noSmoking).eligible, false);

// Other passes Everyone, but not Men.
const other = makeProfile({ gender: 'other' });
assert.equal(compare(makeProfile(), other).eligible, true);
assert.equal(
  compare(makeProfile({}, { gender_preference: 'men' }), other).eligible,
  false,
);

// Age boundaries are inclusive.
const ageFilter = makeProfile({}, { min_age: 20, max_age: 25 });
assert.equal(
  compare(ageFilter, makeProfile({ birth_date: '2006-10-10' })).eligible,
  true,
);
assert.equal(
  compare(ageFilter, makeProfile({ birth_date: '2006-10-11' })).eligible,
  false,
);
console.log(
  'PASS ID5: Candidate born 2006-10-11 is age 19 on 2026-10-10. Minimum age 20 returned eligible: false; expected false.',
);

assert.equal(
  compare(ageFilter, makeProfile({ birth_date: null })).eligible,
  false,
);
// Maximum age boundary - exactly 25 should pass.
assert.equal(
  compare(ageFilter, makeProfile({ birth_date: '2001-10-10' })).eligible,
  true,
);
// One year above the maximum age should fail.
assert.equal(
  compare(ageFilter, makeProfile({ birth_date: '2000-10-10' })).eligible,
  false,
);

// Roughly one degree of latitude is about 69 miles.
const nearbyOnly = makeProfile(
  { latitude: 0, longitude: 0 },
  { max_distance_miles: 50 },
);
const distant = makeProfile({ latitude: 1, longitude: 0 });

const distanceResult = compare(nearbyOnly, distant);
assert.ok(distanceResult.distanceMiles > 69);
assert.ok(distanceResult.distanceMiles < 70);
assert.equal(distanceResult.eligible, false);

// Missing location fails an active distance filter.
assert.equal(
  compare(nearbyOnly, makeProfile({ latitude: null, longitude: null }))
    .eligible,
  false,
);

console.log('All mutual preference checks passed.');
