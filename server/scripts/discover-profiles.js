const path = require('node:path');
const mysql = require('mysql2/promise');
const { discoverProfiles } = require('../services/discovery');
require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
  quiet: true,
});
async function main() {
  const [id, min, ...overrides] = process.argv.slice(2);
  if (!id || (min !== undefined && !/^\d+$/.test(min)))
    throw Error(
      'Usage: node scripts/discover-profiles.js PROFILE_ID [MINIMUM_PERCENT] [OVERRIDE_SLUG ...]',
    );
  const options = {};
  if (min !== undefined) options.minimum = Number(min);
  if (overrides.length) options.overrides = overrides;
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    supportBigNumbers: true,
    bigNumberStrings: true,
    dateStrings: true,
  });
  try {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await db.query('START TRANSACTION READ ONLY');
    const result = await discoverProfiles(db, id, options);
    await db.commit();
    console.log(
      'LOCAL TOOL: mutual blocks and active skips are enforced. An authenticated API is still pending.',
    );
    console.log(
      `${result.total} eligible results. Command-line filters are temporary; saved settings are unchanged.`,
    );
    console.table(
      result.results.map(({ matchedOverrides, ...row }) => ({
        ...row,
        override: matchedOverrides.join(', '),
      })),
    );
    if (result.hasMore)
      console.log('Additional results exist beyond this page.');
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    await db.end();
  }
}
main().catch((error) => {
  console.error('Discovery failed:', error.message);
  process.exitCode = 1;
});
