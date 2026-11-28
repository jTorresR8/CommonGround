// Local development data only. Run after copying into server/scripts/.
const path = require('node:path');
const fs = require('node:fs/promises');
const mysql = require('mysql2/promise');
const { hashPassword, verifyPassword } = require('../services/passwords');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const PASSWORD = 'DemoOnly!2026';
const COUNT = 100;
const firstNames = ['Alex', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Sam', 'Jamie', 'Avery', 'Cameron', 'Drew', 'Quinn', 'Reese', 'Parker', 'Skyler', 'Rowan', 'Charlie', 'Emerson', 'Finley', 'Dakota'];
const lastNames = ['Rivera', 'Chen', 'Patel', 'Brooks', 'Santos'];
const activities = ['finding new coffee spots', 'weekend hikes', 'movie nights', 'trying new recipes', 'reading at the park', 'live music', 'board games', 'campus events', 'casual sports', 'exploring Gainesville'];

function createDemo(index, today = new Date()) {
  const number = String(index + 1).padStart(3, '0');
  const mode = index < 50 ? 'friends' : 'dating';
  const name = `${firstNames[index % firstNames.length]} ${lastNames[Math.floor(index / firstNames.length)]}`;
  const age = 19 + (index % 10);
  return {
    email: `demo${number}@commonground.example`,
    name,
    mode,
    gender: ['man', 'woman', 'other'][index % 3],
    birthDate: `${today.getUTCFullYear() - age}-01-01`,
    latitude: (29.6516 + ((index % 10) - 5) * 0.004).toFixed(6),
    longitude: (-82.3248 + (Math.floor(index / 10) - 5) * 0.004).toFixed(6),
    bio: `[DEMO] Fictional test profile. I enjoy ${activities[index % activities.length]} and ${activities[(index + 3) % activities.length]}. ${mode === 'friends' ? 'Looking for new friends around campus.' : 'Looking to meet someone with shared interests.'}`,
  };
}

function chooseInterests(catalog, index) {
  // Reproducible mixture of overlapping and distinct selections.
  let randomState = index + 719;
  const random = () => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  };
  const pool = catalog.slice();
  for (let position = pool.length - 1; position > 0; position--) {
    const other = Math.floor(random() * (position + 1));
    [pool[position], pool[other]] = [pool[other], pool[position]];
  }
  const selected = new Map();
  const anchorStart = (index % 5) * 3;
  for (let offset = 0; offset < 3; offset++) {
    const item = catalog[(anchorStart + offset) % catalog.length];
    selected.set(item.id, item);
  }
  for (const item of pool) {
    if (selected.size >= Math.min(catalog.length, 8 + (index % 6))) break;
    selected.set(item.id, item);
  }
  return [...selected.values()];
}

function csvCell(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is disabled in production.');
  const host = process.env.DB_HOST || 'localhost';
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error('This seed file only targets a local database.');
  }
  if (!process.env.DB_NAME) throw new Error('DB_NAME is missing from server/.env.');

  const db = await mysql.createConnection({
    host,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    supportBigNumbers: true,
    bigNumberStrings: true,
  });

  const logins = [['email', 'password', 'display_name', 'mode', 'profile_id', 'interests']];
  let created = 0;
  let preserved = 0;
  try {
    // Fail before inserting anything if the account-details migration is missing.
    await db.execute('SELECT display_name, phone_number FROM user_details LIMIT 0');
    const [catalog] = await db.execute(
      `SELECT CAST(i.id AS CHAR) AS id, i.name
       FROM interests i
       ORDER BY (SELECT COUNT(*) FROM profile_interests pi WHERE pi.interest_id = i.id) DESC, i.id
       LIMIT 120`,
    );
    if (catalog.length < 3) throw new Error('Import at least three interests before running this file.');

    await db.beginTransaction();
    for (let index = 0; index < COUNT; index++) {
      const demo = createDemo(index);
      const [existing] = await db.execute(
        'SELECT CAST(id AS CHAR) AS id, password_hash FROM users WHERE email = ? FOR UPDATE',
        [demo.email],
      );
      let userId;
      if (existing.length) {
        if (!await verifyPassword(existing[0].password_hash, PASSWORD)) {
          throw new Error(`An account already uses ${demo.email} with a different password; nothing was overwritten.`);
        }
        userId = existing[0].id;
        preserved++;
      } else {
        const hash = await hashPassword(PASSWORD);
        await db.execute('INSERT INTO users (email, password_hash, is_demo) VALUES (?, ?, TRUE)', [demo.email, hash]);
        const [users] = await db.execute('SELECT CAST(id AS CHAR) AS id FROM users WHERE email = ?', [demo.email]);
        userId = users[0].id;
        await db.execute(
          `INSERT INTO user_details (user_id, display_name, birth_date, gender, latitude, longitude, drinks, smokes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [userId, demo.name, demo.birthDate, demo.gender, demo.latitude, demo.longitude, index % 2, index % 7 === 0 ? 1 : 0],
        );
        await db.execute(
          'INSERT INTO profiles (user_id, mode, display_name, bio) VALUES (?, ?, ?, ?)',
          [userId, demo.mode, demo.name, demo.bio],
        );
        const [profiles] = await db.execute('SELECT CAST(id AS CHAR) AS id FROM profiles WHERE user_id = ? AND mode = ?', [userId, demo.mode]);
        const profileId = profiles[0].id;
        await db.execute('INSERT INTO profile_discovery_settings (profile_id) VALUES (?)', [profileId]);
        for (const interest of chooseInterests(catalog, index)) {
          await db.execute('INSERT INTO profile_interests (profile_id, interest_id) VALUES (?, ?)', [profileId, interest.id]);
        }
        created++;
      }
      const [profiles] = await db.execute(
        `SELECT CAST(p.id AS CHAR) AS id, p.mode, COALESCE(d.display_name, p.display_name) AS name
         FROM profiles p LEFT JOIN user_details d ON d.user_id = p.user_id WHERE p.user_id = ? ORDER BY p.id`,
        [userId],
      );
      for (const profile of profiles) {
        const [interests] = await db.execute('SELECT i.name FROM profile_interests pi JOIN interests i ON i.id = pi.interest_id WHERE pi.profile_id = ? ORDER BY i.name', [profile.id]);
        logins.push([demo.email, PASSWORD, profile.name, profile.mode, profile.id, interests.map((item) => item.name).join('; ')]);
      }
    }
    await db.commit();
    const outputPath = path.join(__dirname, '..', '..', 'demo-logins.csv');
    await fs.writeFile(outputPath, logins.map((row) => row.map(csvCell).join(',')).join('\n') + '\n');
    console.log(`Created ${created} demo accounts; preserved ${preserved} existing demo accounts.`);
    console.log(`Login list: ${outputPath}`);
    console.log('Emails: demo001@commonground.example through demo100@commonground.example');
    console.log(`Demo-only password: ${PASSWORD}`);
    console.log('Use minimum compatibility 0 while browsing the demo population. Existing blocks, skips and preferences still apply.');
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    await db.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Demo seed failed:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { createDemo, chooseInterests };
