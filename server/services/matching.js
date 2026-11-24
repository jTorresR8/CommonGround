// Legacy scoring baseline retained for regression comparisons; discovery uses matching-v2.js.
// Starting weights; we can tune these after testing.
const WEIGHTS = {
  category: 1,
  grouping: 3,
  specific: 6,
};

function prepareProfile(profile) {
  const selected = new Set(profile.selectedSlugs);
  const interests = new Map();

  for (const interest of profile.expandedInterests) {
    if (!Object.hasOwn(WEIGHTS, interest.level)) {
      throw new Error(`Unknown scoring level: ${interest.level}`);
    }

    // Using a Map counts each interest only once.
    const existing = interests.get(interest.slug);

    if (existing && existing.level !== interest.level) {
      throw new Error(`Conflicting levels for ${interest.slug}`);
    }

    interests.set(interest.slug, interest);
  }

  for (const slug of selected) {
    if (!interests.has(slug)) {
      throw new Error(`Selected interest missing from expansion: ${slug}`);
    }
  }

  return { selected, interests };
}

function calculateCompatibility(firstProfile, secondProfile) {
  const first = prepareProfile(firstProfile);
  const second = prepareProfile(secondProfile);

  // Missing preferences are not evidence of compatibility.
  if (first.selected.size === 0 || second.selected.size === 0) {
    return { score: 0, sharedInterests: [] };
  }

  const sharedInterests = [];
  let firstTotal = 0;
  let secondTotal = 0;
  let sharedTotal = 0;

  for (const interest of first.interests.values()) {
    const weight = WEIGHTS[interest.level];
    firstTotal += weight;

    const other = second.interests.get(interest.slug);

    if (other) {
      if (other.level !== interest.level) {
        throw new Error(`Conflicting levels for ${interest.slug}`);
      }

      sharedTotal += weight;
      sharedInterests.push(interest.slug);
    }
  }

  for (const interest of second.interests.values()) {
    secondTotal += WEIGHTS[interest.level];
  }

  const identicalSelections =
    first.selected.size === second.selected.size &&
    [...first.selected].every((slug) => second.selected.has(slug));

  const rawScore = ((2 * sharedTotal) / (firstTotal + secondTotal)) * 100;

  // Reserve 100% for identical explicit selections.
  const score = identicalSelections ? 100 : Math.min(99, Math.round(rawScore));

  return {
    score,
    sharedInterests: sharedInterests.sort(),
  };
}

module.exports = { calculateCompatibility };
