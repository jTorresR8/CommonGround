const { checkMutualPreferences } = require('./eligibility');
const {
  loadMatchingCatalog,
  loadMatchingProfiles,
} = require('./matching-data');

function complete(profile) {
  return (
    profile.settings &&
    profile.details &&
    ['man', 'woman', 'other'].includes(profile.details.gender) &&
    new Set(profile.selectedSlugs).size >= 3
  );
}

// Internal service. Public routes must authenticate the user and verify profile ownership.
function rankCandidates(viewer, candidates, compare, options = {}) {
  if (
    !viewer.is_active ||
    !['friends', 'dating', 'study_buddy'].includes(viewer.mode)
  ) {
    throw new Error('Choose an active Friends, Dating, or Study Buddy profile.');
  }

  if (viewer.mode === 'study_buddy' && !viewer.courseIds?.length) {
      throw new Error('Add at least one course to your Study Buddy profile.');
    }
    if (!complete(viewer))
      throw new Error(
        'Complete your gender, settings, and three interest selections first.',
      );
    const minimum = options.minimum ?? Number(viewer.settings.min_compatibility);
    const overrides = options.overrides ?? viewer.overrideSlugs ?? [];
    const limit = options.limit ?? 20;
    const offset = options.offset ?? 0;
    if (!Number.isInteger(minimum) || minimum < 0 || minimum > 100)
      throw new Error('Minimum must be 0–100.');
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isInteger(offset) ||
      offset < 0
    )
      throw new Error('Invalid page size or offset.');
    if (
      !Array.isArray(overrides) ||
      overrides.some(
        (slug) =>
          typeof slug !== 'string' || !viewer.selectedSlugs.includes(slug),
      )
    ) {
      throw new Error(
        'Interest overrides must be explicit selections on your profile.',
      );
    }
    const results = [];
    for (const candidate of candidates) {
      if (
        !candidate.is_active ||
        candidate.mode !== viewer.mode ||
        String(candidate.user_id) === String(viewer.user_id) ||
        !complete(candidate)
      )
        continue;

        if (
    viewer.mode === 'study_buddy' &&
    !candidate.courseIds?.some((courseId) =>
      viewer.courseIds.includes(courseId),
    )
  ) {
    continue;
  }
    const eligibility = checkMutualPreferences(
      viewer,
      candidate,
      options.today || new Date(),
    );
    if (!eligibility.eligible) continue;
    const match = compare(viewer.selectedSlugs, candidate.selectedSlugs);
    const matchedOverrides = overrides.filter((slug) =>
      candidate.selectedSlugs.includes(slug),
    );
    if (match.score < minimum && !matchedOverrides.length) continue;
    results.push({
      profileId: String(candidate.id),
      displayName: candidate.display_name,
      score: match.score,
      meaningfulPairs: match.meaningfulPairs,
      distanceMiles:
        eligibility.distanceMiles == null
          ? null
          : Math.round(eligibility.distanceMiles * 10) / 10,
      includedBy: match.score >= minimum ? 'threshold' : 'interest_override',
      matchedOverrides,
    });
  }
  results.sort(
    (a, b) =>
      b.score - a.score ||
      (BigInt(a.profileId) < BigInt(b.profileId)
        ? -1
        : BigInt(a.profileId) > BigInt(b.profileId)
          ? 1
          : 0),
  );
  return {
    total: results.length,
    results: results.slice(offset, offset + limit),
    hasMore: offset + limit < results.length,
  };
}

// Caller supplies a connection and read transaction for a consistent snapshot.
async function discoverProfiles(db, profileId, options = {}) {
  if (!/^[1-9]\d*$/.test(String(profileId)))
    throw new Error('Invalid profile ID.');
  const [viewers] = await db.execute(
    'SELECT id, user_id, mode FROM profiles WHERE id = ?',
    [profileId],
  );
  if (!viewers.length) throw new Error('Profile does not exist.');
    const [ids] = await db.execute(
    `SELECT p.id FROM profiles p
     WHERE p.id = ? OR (
       p.mode = ? AND p.is_active = 1 AND p.user_id <> ?
       AND NOT EXISTS (
         SELECT 1 FROM user_blocks b
         WHERE (b.blocker_user_id = ? AND b.blocked_user_id = p.user_id)
            OR (b.blocked_user_id = ? AND b.blocker_user_id = p.user_id)
       )
       AND NOT EXISTS (
         SELECT 1 FROM profile_skips s
         WHERE s.profile_id = ? AND s.skipped_profile_id = p.id
           AND s.expires_at > UTC_TIMESTAMP(6)
       )
       AND NOT EXISTS (
         SELECT 1 FROM profile_connections c
         WHERE c.profile_id = ? AND c.target_profile_id = p.id
       )
       AND NOT EXISTS (
         SELECT 1 FROM profile_matches m
         WHERE m.profile_low_id = LEAST(?, p.id)
           AND m.profile_high_id = GREATEST(?, p.id)
       )
     )`,
    [
      profileId,
      viewers[0].mode,
      viewers[0].user_id,
      viewers[0].user_id,
      viewers[0].user_id,
      profileId,
      profileId,
      profileId,
      profileId,
    ],
  );
  const profiles = await loadMatchingProfiles(
    db,
    ids.map((row) => String(row.id)),
  );
  const [details] = await db.execute(
    `SELECT p.id, DATE_FORMAT(d.birth_date, '%Y-%m-%d') birth_date,
      d.gender,d.latitude,d.longitude,d.drinks,d.smokes,s.*
     FROM profiles p LEFT JOIN user_details d ON d.user_id=p.user_id
     LEFT JOIN profile_discovery_settings s ON s.profile_id=p.id
     WHERE p.mode=? AND (p.is_active=1 OR p.id=?)`,
    [viewers[0].mode, profileId],
  );
  for (const row of details) {
    const p = profiles.get(String(row.id));
    if (!p) continue;
    p.details = {
      birth_date: row.birth_date,
      gender: row.gender,
      latitude: row.latitude,
      longitude: row.longitude,
      drinks: row.drinks,
      smokes: row.smokes,
    };
    p.settings = row.profile_id == null ? null : row;
  }
  const viewer = profiles.get(String(profileId));
  const [overrides] = await db.execute(
    'SELECT i.slug FROM profile_interest_overrides o JOIN interests i ON i.id=o.interest_id WHERE o.profile_id=?',
    [profileId],
  );
  viewer.overrideSlugs = overrides.map((row) => row.slug);
  const {
    compare,
    names,
    interestDetails,
  } = await loadMatchingCatalog(db);
  const discovery = rankCandidates(
    viewer,
    [...profiles.values()],
    compare,
    options,
  );

  const results = await addProfileDetails(db, discovery.results, viewer, profiles, interestDetails);
  if (results.length === 0) return { ...discovery, results };

  const resultIds = results.map(result => result.profileId);
  const placeholders = resultIds.map(() => '?').join(', ');
  const [links] = await db.execute(
    `SELECT CAST(p.id AS CHAR) AS profileId, sc.provider, sc.discovery_url AS url
     FROM profiles p JOIN social_connections sc ON sc.user_id = p.user_id
     WHERE p.id IN (${placeholders}) AND sc.discovery_url IS NOT NULL
     ORDER BY sc.provider`,
    resultIds,
  );
  return {
    ...discovery,
    results: results.map(result => ({
      ...result,
      socialLinks: links.filter(link => link.profileId === result.profileId)
        .map(({ provider, url }) => ({ provider, url })),
    })),
  };
}

async function addProfileDetails(db, matches, viewer, profiles, interestDetails) {
  const resultIds = matches.map((match) => match.profileId);
  const photoUrlsByProfile = new Map();

  if (resultIds.length > 0) {
    const placeholders = resultIds.map(() => '?').join(', ');
    const [photos] = await db.execute(
      `SELECT CAST(profile_id AS CHAR) AS profileId, CAST(id AS CHAR) AS photoId
      FROM profile_photos
      WHERE profile_id IN (${placeholders})
      ORDER BY profile_id, position, id`,
      resultIds,
    );

    for (const { profileId, photoId } of photos) {
      if (!photoUrlsByProfile.has(profileId)) {
        photoUrlsByProfile.set(profileId, []);
      }
      photoUrlsByProfile.get(profileId).push(`/api/photos/${photoId}`);
    }
  }

  const viewerInterests = new Set(viewer.selectedSlugs);

  return matches.map((match) => {
      const candidate = profiles.get(match.profileId);

      return {
        ...match,
        age: candidate.age ?? null,
        sharedCourses: candidate.courses.filter(course => viewer.courseIds.includes(course.id)),
        isDemo: Boolean(Number(candidate.is_demo)),
        bio: candidate.bio ?? '',
        photoUrls: photoUrlsByProfile.get(String(match.profileId)) ?? [],
        photoUrl: candidate.main_photo_id
          ? `/api/photos/${candidate.main_photo_id}`
          : null,
        interests: candidate.selectedSlugs.map((slug) => ({
          ...interestDetails.get(slug),
          isShared: viewerInterests.has(slug),
        })),
      };
    });
}
module.exports = { rankCandidates, discoverProfiles, addProfileDetails };
