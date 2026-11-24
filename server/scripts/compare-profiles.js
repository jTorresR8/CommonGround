const path = require('node:path');
const mysql = require('mysql2/promise');
const {
  loadMatchingCatalog,
  loadMatchingProfiles,
} = require('../services/matching-data');
require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
  quiet: true,
});

async function main() {
  const ids = process.argv.slice(2);
  if (ids.length !== 2 || ids.some((id) => !/^[1-9]\d*$/.test(id))) {
    throw new Error(
      'Usage: node scripts/compare-profiles.js FIRST_ID SECOND_ID',
    );
  }
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    supportBigNumbers: true,
    bigNumberStrings: true,
  });
  try {
    // Use one consistent read snapshot for the catalog and selections.
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await db.query('START TRANSACTION READ ONLY');
    const { compare, names } = await loadMatchingCatalog(db);
    const profiles = await loadMatchingProfiles(db, ids);
    for (const id of ids) {
      if (!profiles.has(id)) throw new Error(`Profile ${id} does not exist.`);
      if (!profiles.get(id).is_active)
        throw new Error(`Profile ${id} is inactive.`);
    }
    const first = profiles.get(ids[0]),
      second = profiles.get(ids[1]);
    if (
      first.mode !== second.mode ||
      !['friends', 'dating'].includes(first.mode)
    ) {
      throw new Error('Choose two Friends profiles or two Dating profiles.');
    }
    const result = compare(first.selectedSlugs, second.selectedSlugs);
    await db.commit();
    console.log(`${first.display_name} ↔ ${second.display_name}`);
    console.log(`Compatibility (v2): ${result.score}%`);
    console.log(`Meaningful interest pairs: ${result.meaningfulPairs}`);
    console.table(
      result.pairs.map((pair) => ({
        first: names.get(pair.first),
        second: names.get(pair.second),
        similarity: `${Math.round(pair.similarity * 100)}%`,
      })),
    );
    console.log(
      'Score comparison only: discovery filters and completion requirements are not applied here.',
    );
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    await db.end();
  }
}
main().catch((error) => {
  console.error('Comparison failed:', error.message);
  process.exitCode = 1;
});
