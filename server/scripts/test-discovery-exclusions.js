// Integration test: all inserted fixture blocks/skips are rolled back.
const path = require('node:path');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const { discoverProfiles } = require('../services/discovery');
require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
  quiet: true,
});
async function main() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
  });
  try {
    await db.beginTransaction();
    const [profiles] = await db.query(
      "SELECT p.id,p.user_id,u.email FROM profiles p JOIN users u ON u.id=p.user_id WHERE u.email IN ('discovery-fixture-alex@example.invalid','discovery-fixture-sam@example.invalid') AND p.mode='friends'",
    );
    const alex = profiles.find((p) => p.email.includes('-alex@')),
      sam = profiles.find((p) => p.email.includes('-sam@'));
    assert.ok(alex && sam, 'Seeded Alex and Sam fixtures are required');
    const [existing] = await db.execute(
      'SELECT 1 FROM user_blocks WHERE (blocker_user_id=? AND blocked_user_id=?) OR (blocker_user_id=? AND blocked_user_id=?)',
      [alex.user_id, sam.user_id, sam.user_id, alex.user_id],
    );
    assert.equal(
      existing.length,
      0,
      'Existing fixture blocks: refusing to change them',
    );
    const [skips] = await db.execute(
      'SELECT 1 FROM profile_skips WHERE (profile_id=? AND skipped_profile_id=?) OR (profile_id=? AND skipped_profile_id=?)',
      [alex.id, sam.id, sam.id, alex.id],
    );
    assert.equal(
      skips.length,
      0,
      'Existing fixture skips: refusing to change them',
    );
    async function sees(a, b, options = {}) {
      return (
        await discoverProfiles(db, a.id, {
          minimum: 0,
          today: new Date('2026-10-10T12:00:00Z'),
          ...options,
        })
      ).results.some((r) => r.profileId === String(b.id));
    }
    assert.equal(await sees(alex, sam), true);
    assert.equal(await sees(sam, alex), true);
    await db.execute(
      'INSERT INTO user_blocks(blocker_user_id,blocked_user_id) VALUES(?,?)',
      [alex.user_id, sam.user_id],
    );
    assert.equal(
      await sees(alex, sam, { overrides: ['activity-rock-climbing'] }),
      false,
    );
    assert.equal(await sees(sam, alex), false);
    await db.execute(
      'DELETE FROM user_blocks WHERE blocker_user_id=? AND blocked_user_id=?',
      [alex.user_id, sam.user_id],
    );
    assert.equal(await sees(alex, sam), true);
    await db.execute(
      'INSERT INTO user_blocks(blocker_user_id,blocked_user_id) VALUES(?,?)',
      [sam.user_id, alex.user_id],
    );
    assert.equal(await sees(alex, sam), false);
    assert.equal(await sees(sam, alex), false);
    await db.execute(
      'DELETE FROM user_blocks WHERE blocker_user_id=? AND blocked_user_id=?',
      [sam.user_id, alex.user_id],
    );
    await db.execute(
      'INSERT INTO profile_skips(profile_id,skipped_profile_id,expires_at) VALUES(?,?,UTC_TIMESTAMP(6)+INTERVAL 1 DAY)',
      [alex.id, sam.id],
    );
    assert.equal(
      await sees(alex, sam, { overrides: ['activity-rock-climbing'] }),
      false,
    );
    assert.equal(await sees(sam, alex), true, 'Skip should be directional');
    await db.execute(
      'UPDATE profile_skips SET expires_at=UTC_TIMESTAMP(6) WHERE profile_id=? AND skipped_profile_id=?',
      [alex.id, sam.id],
    );
    assert.equal(
      await sees(alex, sam),
      true,
      'Expired skip should allow an eligible candidate',
    );
    await db.execute(
      "UPDATE profile_discovery_settings SET gender_preference='women' WHERE profile_id=?",
      [sam.id],
    );
    assert.equal(
      await sees(alex, sam),
      false,
      'Expired skip must not bypass current eligibility',
    );
    console.log(
      'PASS: blocks in both directions, overrides cannot bypass blocks/skips, unblock, directional skip, expiry, eligibility recheck.',
    );
  } finally {
    await db.rollback();
    await db.end();
    console.log('Fixture changes rolled back.');
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
