const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);

require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
  quiet: true,
});

async function main() {
  const store = new MySQLStore({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    createDatabaseTable: false,
    clearExpired: false,
    connectionLimit: 1,
  });

  const activeId = `test-${randomUUID()}`;
  const expiredId = `test-${randomUUID()}`;

  try {
    await store.onReady();

    const data = {
      testOnly: true,
      cookie: {
        expires: new Date(Date.now() + 60_000).toISOString(),
      },
    };

    await store.set(activeId, data);

    assert.deepEqual(await store.get(activeId), data);
    console.log('PASS: Session saved and retrieved correctly.');

    await store.set(activeId, { ...data, updated: true });

    assert.equal((await store.get(activeId)).updated, true);
    console.log('PASS: Existing session updated correctly.');

    await store.set(expiredId, {
      testOnly: true,
      cookie: {
        expires: new Date(Date.now() - 60_000).toISOString(),
      },
    });

    assert.equal(await store.get(expiredId), null);
    console.log('PASS: Expired session was not returned.');

    await store.destroy(activeId);

    assert.equal(await store.get(activeId), null);
    console.log('PASS: Deleted session was not returned.');
  } finally {
    try {
      await Promise.all([
        store.destroy(activeId),
        store.destroy(expiredId),
      ]);
      console.log('Temporary test sessions removed.');
    } finally {
      await store.close();
    }
  }
}

main().catch((error) => {
  console.error('Session store test failed:', error.message);
  process.exitCode = 1;
});