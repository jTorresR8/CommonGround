const { createMatcher } = require('./matching-v2');

// Broad categories keep low weight. Non-category parents act as groupings,
// e.g. Programming -> Python Programming and Dance -> Belly Dance.
function buildCatalog(interests, relationships) {
  const byId = new Map(interests.map((row) => [String(row.id), row]));
  const parents = new Map();
  const groupingIds = new Set();
  for (const row of relationships) {
    const parent = String(row.parent_id);
    const child = String(row.child_id);
    if (!byId.has(parent) || !byId.has(child)) {
      throw new Error('Interest relationship references a missing interest.');
    }
    groupingIds.add(parent);
    if (!parents.has(child)) parents.set(child, new Set());
    parents.get(child).add(byId.get(parent).slug);
  }
  return interests.map((row) => ({
    slug: row.slug,
    name: row.name,
    level:
      row.kind === 'category'
        ? 'category'
        : row.kind === 'genre' ||
            row.kind === 'grouping' ||
            groupingIds.has(String(row.id))
          ? 'grouping'
          : 'specific',
    parents: [...(parents.get(String(row.id)) || [])],
  }));
}

async function loadMatchingCatalog(db) {
  const [interests] = await db.query(
    `SELECT
      i.id,
      i.slug,
      i.name,
      i.kind,
      COALESCE(b.image_url, m.poster_url, a.image_url) AS imageUrl,
      b.authors_json AS authorsJson,
      b.first_publish_year AS firstPublishYear,
      DATE_FORMAT(m.release_date, '%Y-%m-%d') AS releaseDate
    FROM interests i
    LEFT JOIN artist_metadata a ON a.interest_id = i.id
    LEFT JOIN book_metadata b
      ON b.interest_id = i.id
    LEFT JOIN movie_metadata m
      ON m.interest_id = i.id`,
  );
  const [relationships] = await db.query(
    'SELECT parent_id, child_id FROM interest_relationships',
  );
  const catalog = buildCatalog(interests, relationships);
  return {
    compare: createMatcher(catalog),
    names: new Map(catalog.map((row) => [row.slug, row.name])),
    interestDetails: new Map(
      interests.map((row) => [
        row.slug,
        {
          id: String(row.id),
          slug: row.slug,
          name: row.name,
          kind: row.kind,
          imageUrl: row.imageUrl ?? null,
          releaseDate: row.releaseDate ?? null,
          authors: row.authorsJson
            ? JSON.parse(row.authorsJson)
            : [],
          firstPublishYear: row.firstPublishYear == null
            ? null
            : Number(row.firstPublishYear),
        },
      ]),
    ),
  };
}

// Load a batch instead of querying the database separately for every person.
async function loadMatchingProfiles(db, ids) {
  const uniqueIds = [...new Set(ids.map(String))];
  if (!uniqueIds.length) return new Map();
  if (uniqueIds.some((id) => !/^[1-9]\d*$/.test(id))) {
    throw new Error('Profile IDs must be positive integers.');
  }
  const placeholders = uniqueIds.map(() => '?').join(',');
  const [profiles] = await db.execute(
        `SELECT
       p.id,
       p.user_id,
       COALESCE(d.display_name, p.display_name) AS display_name,
              p.mode,
      p.is_active,
       p.bio,
       u.is_demo,
       TIMESTAMPDIFF(YEAR, d.birth_date, CURDATE()) AS age,
       (
         SELECT CAST(photo.id AS CHAR)
         FROM profile_photos photo
         WHERE photo.profile_id = p.id
         ORDER BY photo.position
         LIMIT 1
       ) AS main_photo_id
     FROM profiles p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN user_details d ON d.user_id = p.user_id
     WHERE p.id IN (${placeholders})`,
    uniqueIds,
  );
  const [selections] = await db.execute(
    `SELECT pi.profile_id, i.slug FROM profile_interests pi
     JOIN interests i ON i.id = pi.interest_id
     WHERE pi.profile_id IN (${placeholders}) ORDER BY i.slug`,
    uniqueIds,
  );
  const result = new Map(
      profiles.map((row) => [
        String(row.id),
        { ...row, selectedSlugs: [], courseIds: [], courses: [] },
      ]),
    );

    for (const row of selections) {
      result.get(String(row.profile_id)).selectedSlugs.push(row.slug);
    }

    const studyProfileIds = profiles
      .filter((profile) => profile.mode === 'study_buddy')
      .map((profile) => String(profile.id));

    if (studyProfileIds.length > 0) {
      const coursePlaceholders = studyProfileIds.map(() => '?').join(',');

      const [courses] = await db.execute(
        `SELECT
          CAST(profile_id AS CHAR) AS profileId,
          CAST(course_id AS CHAR) AS courseId, c.course_code AS courseCode, c.title
        FROM profile_courses JOIN courses c ON c.id = course_id
        WHERE profile_id IN (${coursePlaceholders}) ORDER BY c.course_code, c.id`,
        studyProfileIds,
      );

      for (const course of courses) {
        const profile = result.get(course.profileId);
        profile.courseIds.push(course.courseId);
        profile.courses.push({ id: course.courseId, courseCode: course.courseCode, title: course.title });
      }
    }

    return result;
  }

module.exports = { buildCatalog, loadMatchingCatalog, loadMatchingProfiles };
