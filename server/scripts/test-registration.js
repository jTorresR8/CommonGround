const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { verifyPassword } = require('../services/passwords');

require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
  quiet: true,
});

async function main() {
  const base = `http://localhost:${process.env.PORT || 5000}`;
  const email = `registration-test-${randomUUID()}@example.com`;
  const password = `Test-only-${randomUUID()}`;

  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  try {
    const tokenResponse = await fetch(`${base}/api/auth/csrf`);
    assert.equal(tokenResponse.status, 200);

    const { csrfToken } = await tokenResponse.json();
    assert.match(csrfToken, /^[a-f0-9]{64}$/);

    const sessionCookie = tokenResponse.headers
      .getSetCookie()
      .find((value) => value.startsWith('commonground.sid='));

    assert.ok(sessionCookie, 'Expected a session cookie');
    assert.match(sessionCookie, /;\s*HttpOnly/i);
    assert.match(sessionCookie, /;\s*SameSite=Lax/i);

    const cookie = sessionCookie.split(';')[0];

    async function register(includeToken = true) {
      return fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
          ...(includeToken ? { 'X-CSRF-Token': csrfToken } : {}),
        },
        body: JSON.stringify({ email, password }),
      });
    }

    const rejected = await register(false);
    assert.equal(rejected.status, 403);

    const [before] = await db.execute(
      'SELECT id FROM users WHERE email = ?',
      [email],
    );
    assert.equal(before.length, 0);
    console.log('PASS: Missing CSRF token rejected; no account created.');

    const created = await register();
    assert.equal(created.status, 201);

    const [users] = await db.execute(
      'SELECT password_hash FROM users WHERE email = ?',
      [email],
    );

    assert.equal(users.length, 1);
    assert.notEqual(users[0].password_hash, password);
    assert.equal(
      await verifyPassword(users[0].password_hash, password),
      true,
    );
    console.log('PASS: Account created with a valid password hash.');

    const duplicate = await register();
    assert.equal(duplicate.status, 409);

    const [after] = await db.execute(
      'SELECT id FROM users WHERE email = ?',
      [email],
    );
    assert.equal(after.length, 1);
    console.log('PASS: Duplicate email rejected; only one account exists.');
  } finally {
    try {
      await db.execute('DELETE FROM users WHERE email = ?', [email]);
      console.log('Temporary test account removed.');
    } finally {
      await db.end();
    }
  }
}

main().catch((error) => {
  console.error('Registration test failed:', error.message);
  process.exitCode = 1;
});