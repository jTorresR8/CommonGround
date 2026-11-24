// Explicit local test-data command. Reruns preserve existing fixture accounts.
const path = require('node:path');
const mysql = require('mysql2/promise');
require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
  quiet: true,
});
const fixtures = [
  {
    key: 'alex',
    name: 'TEST Alex - Local Non-smoker',
    gender: 'man',
    drinks: 0,
    smokes: 0,
    latitude: 29.65,
    longitude: -82.32,
    preference: 'everyone',
    smoking: 'no',
    movie: '8835',
    extras: ['activity-running', 'activity-basketball'],
  },
  {
    key: 'maya',
    name: 'TEST Maya - Local Smoker',
    gender: 'woman',
    drinks: 1,
    smokes: 1,
    latitude: 29.66,
    longitude: -82.33,
    preference: 'everyone',
    smoking: 'any',
    movie: '10625',
    extras: ['activity-dance', 'activity-photography'],
  },
  {
    key: 'sam',
    name: 'TEST Sam - Undisclosed Habits',
    gender: 'other',
    drinks: null,
    smokes: null,
    latitude: 29.64,
    longitude: -82.34,
    preference: 'everyone',
    smoking: 'any',
    movie: '8835',
    extras: ['activity-running', 'topic-programming'],
  },
  {
    key: 'jordan',
    name: 'TEST Jordan - Distant',
    gender: 'woman',
    drinks: 0,
    smokes: 0,
    latitude: 25.76,
    longitude: -80.19,
    preference: 'women',
    smoking: 'any',
    movie: '10625',
    extras: ['topic-programming', 'activity-basketball'],
  },
];
async function main() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  try {
    await db.beginTransaction();
    const [interests] = await db.query('SELECT id, slug FROM interests');
    const ids = new Map(interests.map((row) => [row.slug, row.id]));
    for (const fixture of fixtures) {
      fixture.slugs = [
        'activity-creative-writing',
        'activity-rock-climbing',
        `tmdb-movie-${fixture.movie}`,
        ...fixture.extras,
      ];
      for (const slug of fixture.slugs)
        if (!ids.has(slug))
          throw new Error(`Import required interest first: ${slug}`);
    }
    const output = [];
    for (const f of fixtures) {
      const email = `discovery-fixture-${f.key}@example.invalid`;
      const [existing] = await db.execute(
        "SELECT p.id FROM users u LEFT JOIN profiles p ON p.user_id=u.id AND p.mode='friends' WHERE u.email=?",
        [email],
      );
      if (existing.length) {
        if (!existing[0].id)
          throw new Error(`Incomplete fixture account: ${f.key}`);
        output.push({
          profileId: existing[0].id,
          name: f.name,
          status: 'preserved',
        });
        continue;
      }
      const [user] = await db.execute(
        'INSERT INTO users(email,password_hash) VALUES(?,?)',
        [email, 'TEST_ACCOUNT_LOGIN_DISABLED'],
      );
      const [profile] = await db.execute(
        "INSERT INTO profiles(user_id,mode,display_name,bio) VALUES(?,'friends',?,'Fictional local discovery test fixture. Not a real person.')",
        [user.insertId, f.name],
      );
      await db.execute(
        'INSERT INTO user_details(user_id,birth_date,gender,latitude,longitude,drinks,smokes) VALUES(?,?,?,?,?,?,?)',
        [
          user.insertId,
          '2004-06-15',
          f.gender,
          f.latitude,
          f.longitude,
          f.drinks,
          f.smokes,
        ],
      );
      await db.execute(
        'INSERT INTO profile_discovery_settings(profile_id,gender_preference,min_age,max_age,max_distance_miles,smoking_preference,min_compatibility) VALUES(?,?,20,25,50,?,0)',
        [profile.insertId, f.preference, f.smoking],
      );
      for (const slug of f.slugs)
        await db.execute(
          'INSERT INTO profile_interests(profile_id,interest_id) VALUES(?,?)',
          [profile.insertId, ids.get(slug)],
        );
      output.push({
        profileId: profile.insertId,
        name: f.name,
        status: 'created',
      });
    }
    await db.commit();
    console.table(output);
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    await db.end();
  }
}
main().catch((error) => {
  console.error('Fixture seed failed:', error.message);
  process.exitCode = 1;
});
