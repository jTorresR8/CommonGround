const path = require('node:path');
const fs = require('node:fs/promises');
const mysql = require('mysql2/promise');

require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
});

async function main() {
  const filePath = path.join(
    __dirname,
    '..',
    '..',
    'data',
    'general-interests.json',
  );

  const catalog = JSON.parse(await fs.readFile(filePath, 'utf8'));
  const interests = catalog.interests;

  if (!Array.isArray(interests) || interests.length === 0) {
    throw new Error('The JSON must contain a nonempty interests array.');
  }

  // Validate everything before changing the database.
  const bySlug = new Map();

  for (const interest of interests) {
    for (const [field, limit] of Object.entries({
      slug: 191,
      name: 255,
      kind: 50,
    })) {
      if (
        typeof interest[field] !== 'string' ||
        !interest[field].trim() ||
        interest[field].length > limit
      ) {
        throw new Error(`Invalid ${field}: ${interest.slug}`);
      }
    }

    if (bySlug.has(interest.slug)) {
      throw new Error(`Duplicate slug: ${interest.slug}`);
    }

    if (!Array.isArray(interest.parents)) {
      throw new Error(`Missing parents array: ${interest.slug}`);
    }

    bySlug.set(interest.slug, interest);
  }

  // Check that every parent exists and the hierarchy has no cycles.
  const visiting = new Set();
  const visited = new Set();

  function visit(slug) {
    if (visiting.has(slug)) {
      throw new Error(`Circular relationship involving ${slug}`);
    }
    if (visited.has(slug)) return;

    const interest = bySlug.get(slug);
    if (!interest) {
      throw new Error(`Unknown parent: ${slug}`);
    }

    visiting.add(slug);
    for (const parent of interest.parents) {
      visit(parent);
    }
    visiting.delete(slug);
    visited.add(slug);
  }

  for (const slug of bySlug.keys()) {
    visit(slug);
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    charset: 'utf8mb4',
  });

  try {
    await connection.beginTransaction();

    const ids = new Map();

    // First create all interests so their parent IDs are available.
    for (const interest of interests) {
      await connection.execute(
        `INSERT INTO interests (slug, name, kind)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           kind = VALUES(kind)`,
        [interest.slug, interest.name, interest.kind],
      );

      const [rows] = await connection.execute(
        'SELECT id FROM interests WHERE slug = ?',
        [interest.slug],
      );

      ids.set(interest.slug, rows[0].id);
    }

    // Then connect each child to its parent categories.
    let relationshipCount = 0;

    for (const interest of interests) {
      for (const parentSlug of new Set(interest.parents)) {
        await connection.execute(
          `INSERT INTO interest_relationships (parent_id, child_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE parent_id = VALUES(parent_id)`,
          [ids.get(parentSlug), ids.get(interest.slug)],
        );

        relationshipCount++;
      }
    }

    await connection.commit();

    const candidates = interests.filter(
      (interest) => interest.review_status === 'candidate_review_required',
    ).length;

    console.log(`Imported or refreshed ${interests.length} interests.`);
    console.log(`Processed ${relationshipCount} parent relationships.`);
    console.log(`${candidates} entries still need editorial review.`);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error('Interest import failed:', error.message);
  process.exitCode = 1;
});
