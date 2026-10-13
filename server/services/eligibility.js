function ageOnDate(birthDate, today) {
  if (!birthDate) return null;

  // Expect YYYY-MM-DD, not a timestamp.
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return null;

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  let age = today.getUTCFullYear() - year;

  const birthdayPending =
    today.getUTCMonth() + 1 < month ||
    (today.getUTCMonth() + 1 === month && today.getUTCDate() < day);

  if (birthdayPending) age--;

  return age >= 0 ? age : null;
}

function distanceMiles(first, second) {
  const values = [
    first.latitude,
    first.longitude,
    second.latitude,
    second.longitude,
  ];

  if (values.some((value) => value == null || value === '')) {
    return null;
  }

  const [lat1, lon1, lat2, lon2] = values.map(Number);

  if (
    ![lat1, lon1, lat2, lon2].every(Number.isFinite) ||
    Math.abs(lat1) > 90 ||
    Math.abs(lat2) > 90 ||
    Math.abs(lon1) > 180 ||
    Math.abs(lon2) > 180
  ) {
    return null;
  }

  const radians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeChange = radians(lat2 - lat1);
  const longitudeChange = radians(lon2 - lon1);

  const a =
    Math.sin(latitudeChange / 2) ** 2 +
    Math.cos(radians(lat1)) *
      Math.cos(radians(lat2)) *
      Math.sin(longitudeChange / 2) ** 2;

  const bounded = Math.min(1, Math.max(0, a));

  // Great-circle distance, in miles—not driving distance.
  return 3958.7613 * 2 * Math.atan2(Math.sqrt(bounded), Math.sqrt(1 - bounded));
}

function habitAllowed(preference, habit) {
  if (!['any', 'yes', 'no'].includes(preference)) {
    throw new Error(`Unknown habit preference: ${preference}`);
  }

  // Undisclosed habits pass either preference.
  if (habit == null || preference === 'any') return true;

  if (![true, false, 0, 1].includes(habit)) {
    throw new Error('Habit must be true, false, 0, 1, or null.');
  }

  return preference === 'yes'
    ? habit === true || habit === 1
    : habit === false || habit === 0;
}

function checkOneDirection(viewer, candidate, distance, today) {
  const settings = viewer.settings;
  const reasons = [];

  const requiredGender = {
    men: 'man',
    women: 'woman',
    everyone: null,
  };

  if (!Object.hasOwn(requiredGender, settings.gender_preference)) {
    throw new Error('Unknown gender preference.');
  }

  const gender = requiredGender[settings.gender_preference];

  if (gender && candidate.details.gender !== gender) {
    reasons.push('gender');
  }

  const age = ageOnDate(candidate.details.birth_date, today);

  if (settings.min_age != null || settings.max_age != null) {
    if (age == null) {
      reasons.push('age_unknown');
    } else if (
      (settings.min_age != null && age < settings.min_age) ||
      (settings.max_age != null && age > settings.max_age)
    ) {
      reasons.push('age');
    }
  }

  if (settings.max_distance_miles != null) {
    if (distance == null) {
      reasons.push('distance_unknown');
    } else if (distance > Number(settings.max_distance_miles)) {
      reasons.push('distance');
    }
  }

  if (!habitAllowed(settings.drinking_preference, candidate.details.drinks)) {
    reasons.push('drinking');
  }

  if (!habitAllowed(settings.smoking_preference, candidate.details.smokes)) {
    reasons.push('smoking');
  }

  return reasons;
}

function checkMutualPreferences(first, second, today = new Date()) {
  const distance = distanceMiles(first.details, second.details);

  const firstReasons = checkOneDirection(first, second, distance, today);
  const secondReasons = checkOneDirection(second, first, distance, today);

  return {
    eligible: firstReasons.length === 0 && secondReasons.length === 0,
    distanceMiles: distance,
    firstReasons,
    secondReasons,
  };
}

module.exports = { checkMutualPreferences };
