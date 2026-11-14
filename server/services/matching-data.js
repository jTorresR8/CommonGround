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
    'SELECT id, slug, name, kind FROM interests',
  );
  const [relationships] = await db.query(
    'SELECT parent_id, child_id FROM interest_relationships',
  );
  const catalog = buildCatalog(interests, relationships);
  return {
    compare: createMatcher(catalog),
    names: new Map(catalog.map((row) => [row.slug, row.name])),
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
       (
         SELECT CAST(photo.id AS CHAR)
         FROM profile_photos photo
         WHERE photo.profile_id = p.id
         ORDER BY photo.position
         LIMIT 1
       ) AS main_photo_id
     FROM profiles p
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
    profiles.map((row) => [String(row.id), { ...row, selectedSlugs: [] }]),
  );
  for (const row of selections)
    result.get(String(row.profile_id)).selectedSlugs.push(row.slug);
  return result;
}

module.exports = { buildCatalog, loadMatchingCatalog, loadMatchingProfiles };
